const { Requirement } = require('../models/Requirement');
const { RequirementVersion } = require('../models/RequirementVersion');
const { Project } = require('../models/Project');
const { ScopeBaseline } = require('../models/ScopeBaseline');
const { ApiError, asyncHandler } = require('../utils/apiError');
const { getAccessibleProjectFilter, userHasProjectAccess } = require('../middleware/projectAccess');
const { recordAudit } = require('../services/auditService');
const { notifyUsers } = require('../services/notificationService');

const generateNextRequirementCode = async (project) => {
  const count = await Requirement.countDocuments({ projectId: project._id });
  let num = count + 1;
  let code = `REQ-${String(num).padStart(3, '0')}`;
  while (await Requirement.exists({ projectId: project._id, requirementCode: code })) {
    num += 1;
    code = `REQ-${String(num).padStart(3, '0')}`;
  }
  return code;
};

exports.listAllAccessibleRequirements = asyncHandler(async (req, res) => {
  const projectFilter = getAccessibleProjectFilter(req.user);
  const accessibleProjects = await Project.find(projectFilter).select('_id name code').lean();
  const projectIds = accessibleProjects.map((p) => p._id);

  const query = { projectId: { $in: projectIds } };
  if (req.query.projectId) query.projectId = req.query.projectId;
  if (req.query.category) query.category = req.query.category;
  if (req.query.priority) query.priority = req.query.priority;
  if (req.query.status) query.status = req.query.status;
  if (req.query.search) {
    const rx = new RegExp(req.query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    query.$or = [{ title: rx }, { description: rx }, { requirementCode: rx }];
  }

  const requirements = await Requirement.find(query)
    .populate('projectId', 'name code baselineId')
    .populate('assignedDeveloper', 'name email role')
    .populate('createdBy', 'name email role')
    .sort({ updatedAt: -1 })
    .lean();

  res.json({ success: true, data: requirements });
});

exports.listProjectRequirements = asyncHandler(async (req, res) => {
  const query = { projectId: req.project._id };
  if (req.query.category) query.category = req.query.category;
  if (req.query.priority) query.priority = req.query.priority;
  if (req.query.status) query.status = req.query.status;
  if (req.query.search) {
    const rx = new RegExp(req.query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    query.$or = [{ title: rx }, { description: rx }, { requirementCode: rx }];
  }

  const requirements = await Requirement.find(query)
    .populate('assignedDeveloper', 'name email role')
    .populate('createdBy', 'name email role')
    .sort({ requirementCode: 1 })
    .lean();

  res.json({ success: true, data: requirements });
});

exports.createRequirement = asyncHandler(async (req, res) => {
  const project = req.project;
  const {
    requirementCode,
    title,
    description,
    category,
    priority,
    estimatedEffort,
    acceptanceCriteria = [],
    assignedDeveloper,
    status
  } = req.body;

  if (!title || !description || estimatedEffort === undefined) {
    throw new ApiError(400, 'Title, description, and estimatedEffort are required.');
  }

  const hasBaseline = await ScopeBaseline.exists({ projectId: project._id });

  // Critical PRD Rule: After baseline is locked, direct requirement additions cannot silently inflate approved scope.
  let effectiveStatus = status || 'Draft';
  if (hasBaseline && effectiveStatus === 'Approved') {
    effectiveStatus = 'Pending Approval';
  }

  const code = requirementCode || (await generateNextRequirementCode(project));

  const requirement = await Requirement.create({
    projectId: project._id,
    requirementCode: code,
    title,
    description,
    category: category || 'Functional',
    priority: priority || 'Medium',
    estimatedEffort: Number(estimatedEffort),
    acceptanceCriteria: Array.isArray(acceptanceCriteria) ? acceptanceCriteria : [],
    assignedDeveloper: assignedDeveloper || null,
    version: 1,
    status: effectiveStatus,
    isBaselineItem: false,
    createdBy: req.user._id
  });

  await RequirementVersion.create({
    requirementId: requirement._id,
    projectId: project._id,
    versionNumber: 1,
    previousData: null,
    updatedData: {
      requirementCode: requirement.requirementCode,
      title: requirement.title,
      description: requirement.description,
      category: requirement.category,
      priority: requirement.priority,
      estimatedEffort: requirement.estimatedEffort,
      acceptanceCriteria: requirement.acceptanceCriteria,
      status: requirement.status
    },
    changeSummary: 'Initial requirement created',
    modifiedBy: req.user._id
  });

  await recordAudit({
    projectId: project._id,
    userId: req.user._id,
    action: 'REQUIREMENT_CREATED',
    entityType: 'Requirement',
    entityId: requirement._id,
    newValue: {
      requirementCode: requirement.requirementCode,
      title: requirement.title,
      estimatedEffort: requirement.estimatedEffort,
      status: requirement.status
    },
    details: `Created requirement ${requirement.requirementCode}: "${requirement.title}"`
  });

  const populated = await Requirement.findById(requirement._id)
    .populate('assignedDeveloper', 'name email role')
    .populate('createdBy', 'name email role');

  res.status(201).json({ success: true, data: populated });
});

exports.getRequirementById = asyncHandler(async (req, res) => {
  const requirement = await Requirement.findById(req.params.id)
    .populate('projectId', 'name code managerId clientId teamMembers baselineId')
    .populate('assignedDeveloper', 'name email role')
    .populate('createdBy', 'name email role')
    .lean();

  if (!requirement) {
    throw new ApiError(404, 'Requirement not found.');
  }
  if (!userHasProjectAccess(req.user, requirement.projectId)) {
    throw new ApiError(403, 'You do not have access to this requirement.');
  }

  res.json({ success: true, data: requirement });
});

exports.updateRequirement = asyncHandler(async (req, res) => {
  const requirement = await Requirement.findById(req.params.id);
  if (!requirement) {
    throw new ApiError(404, 'Requirement not found.');
  }

  const project = await Project.findById(requirement.projectId);
  if (!project) {
    throw new ApiError(404, 'Parent project not found.');
  }
  if (
    req.user.role !== 'Admin' &&
    !(req.user.role === 'Project Manager' && String(project.managerId) === String(req.user._id))
  ) {
    throw new ApiError(403, 'Only the Project Manager or Admin can update requirements directly.');
  }

  const hasBaseline = Boolean(project.baselineId);
  // If baseline is locked and requirement is already Approved/baseline, disallow silently changing approved effort/scope without CR
  if (
    hasBaseline &&
    (requirement.status === 'Approved' || requirement.status === 'Modified') &&
    (req.body.estimatedEffort !== undefined && Number(req.body.estimatedEffort) !== requirement.estimatedEffort)
  ) {
    throw new ApiError(
      400,
      'Project baseline is locked. Submit and approve a Change Request to alter approved requirement effort or scope.'
    );
  }

  const previousData = {
    title: requirement.title,
    description: requirement.description,
    category: requirement.category,
    priority: requirement.priority,
    estimatedEffort: requirement.estimatedEffort,
    acceptanceCriteria: requirement.acceptanceCriteria,
    status: requirement.status,
    assignedDeveloper: requirement.assignedDeveloper
  };

  const fields = [
    'title',
    'description',
    'category',
    'priority',
    'estimatedEffort',
    'acceptanceCriteria',
    'assignedDeveloper',
    'status'
  ];

  for (const field of fields) {
    if (req.body[field] !== undefined) {
      requirement[field] = field === 'estimatedEffort' ? Number(req.body[field]) : req.body[field];
    }
  }

  requirement.version += 1;
  await requirement.save();

  const updatedData = {
    title: requirement.title,
    description: requirement.description,
    category: requirement.category,
    priority: requirement.priority,
    estimatedEffort: requirement.estimatedEffort,
    acceptanceCriteria: requirement.acceptanceCriteria,
    status: requirement.status,
    assignedDeveloper: requirement.assignedDeveloper
  };

  await RequirementVersion.create({
    requirementId: requirement._id,
    projectId: project._id,
    versionNumber: requirement.version,
    previousData,
    updatedData,
    changeSummary: req.body.changeSummary || 'Requirement metadata updated',
    modifiedBy: req.user._id
  });

  await recordAudit({
    projectId: project._id,
    userId: req.user._id,
    action: 'REQUIREMENT_UPDATED',
    entityType: 'Requirement',
    entityId: requirement._id,
    previousValue: previousData,
    newValue: updatedData,
    details: `Updated requirement ${requirement.requirementCode} to v${requirement.version}`
  });

  await notifyUsers({
    userIds: [requirement.assignedDeveloper, project.clientId],
    projectId: project._id,
    relatedEntityType: 'Requirement',
    relatedEntityId: requirement._id,
    message: `Requirement ${requirement.requirementCode} ("${requirement.title}") was updated to v${requirement.version}.`,
    type: 'REQUIREMENT_UPDATED',
    excludeUserId: req.user._id
  });

  const populated = await Requirement.findById(requirement._id)
    .populate('assignedDeveloper', 'name email role')
    .populate('createdBy', 'name email role');

  res.json({ success: true, data: populated });
});

exports.deleteRequirement = asyncHandler(async (req, res) => {
  const requirement = await Requirement.findById(req.params.id);
  if (!requirement) {
    throw new ApiError(404, 'Requirement not found.');
  }

  const project = await Project.findById(requirement.projectId);
  if (!project) {
    throw new ApiError(404, 'Parent project not found.');
  }
  if (
    req.user.role !== 'Admin' &&
    !(req.user.role === 'Project Manager' && String(project.managerId) === String(req.user._id))
  ) {
    throw new ApiError(403, 'Only the Project Manager or Admin can delete requirements.');
  }

  if (requirement.isBaselineItem) {
    throw new ApiError(
      400,
      'Baseline requirements cannot be deleted directly. Submit a "Requirement Removal" Change Request instead.'
    );
  }

  await recordAudit({
    projectId: project._id,
    userId: req.user._id,
    action: 'REQUIREMENT_DELETED',
    entityType: 'Requirement',
    entityId: requirement._id,
    previousValue: {
      requirementCode: requirement.requirementCode,
      title: requirement.title,
      status: requirement.status
    },
    details: `Deleted non-baseline requirement ${requirement.requirementCode}`
  });

  await Requirement.deleteOne({ _id: requirement._id });
  res.json({ success: true, message: 'Requirement deleted successfully.' });
});

exports.getRequirementVersions = asyncHandler(async (req, res) => {
  const requirement = await Requirement.findById(req.params.id).populate('projectId').lean();
  if (!requirement) {
    throw new ApiError(404, 'Requirement not found.');
  }
  if (!userHasProjectAccess(req.user, requirement.projectId)) {
    throw new ApiError(403, 'Access denied.');
  }

  const versions = await RequirementVersion.find({ requirementId: requirement._id })
    .populate('modifiedBy', 'name email role')
    .populate('changeRequestId', 'changeCode title status')
    .sort({ versionNumber: -1 })
    .lean();

  res.json({ success: true, data: versions });
});
