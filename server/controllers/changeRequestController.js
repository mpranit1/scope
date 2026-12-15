const { ChangeRequest, CHANGE_TYPES, CHANGE_STATUSES } = require('../models/ChangeRequest');
const { Project } = require('../models/Project');
const { Requirement } = require('../models/Requirement');
const { RequirementVersion } = require('../models/RequirementVersion');
const { Comment } = require('../models/Comment');
const { ApiError, asyncHandler } = require('../utils/apiError');
const { parsePagination } = require('../utils/sanitize');
const { getAccessibleProjectFilter, userHasProjectAccess } = require('../middleware/projectAccess');
const { computeChangeRequestImpact } = require('../services/impactAnalysisService');
const { checkAndNotifyHighScopeCreep } = require('../services/scopeCalculationService');
const { recordAudit } = require('../services/auditService');
const { notifyUsers } = require('../services/notificationService');

const generateChangeCode = async (projectId) => {
  const count = await ChangeRequest.countDocuments({ projectId });
  let num = count + 1;
  let code = `CR-${String(num).padStart(3, '0')}`;
  while (await ChangeRequest.exists({ projectId, changeCode: code })) {
    num += 1;
    code = `CR-${String(num).padStart(3, '0')}`;
  }
  return code;
};

exports.listChangeRequests = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const projectFilter = getAccessibleProjectFilter(req.user);
  const accessibleProjects = await Project.find(projectFilter).select('_id').lean();
  const accessibleIds = accessibleProjects.map((p) => p._id);

  const query = { projectId: { $in: accessibleIds } };
  if (req.query.projectId) {
    if (!accessibleIds.some((id) => String(id) === String(req.query.projectId))) {
      throw new ApiError(403, 'You do not have access to this project.');
    }
    query.projectId = req.query.projectId;
  }
  if (req.query.status && CHANGE_STATUSES.includes(req.query.status)) {
    query.status = req.query.status;
  }
  if (req.query.changeType && CHANGE_TYPES.includes(req.query.changeType)) {
    query.changeType = req.query.changeType;
  }
  if (req.query.impactLevel) {
    query.impactLevel = req.query.impactLevel;
  }
  if (req.query.search) {
    const rx = new RegExp(req.query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    query.$or = [{ title: rx }, { description: rx }, { changeCode: rx }];
  }

  const [items, total] = await Promise.all([
    ChangeRequest.find(query)
      .populate('projectId', 'name code status hourlyRate originalBudget currentBudget deadline')
      .populate('requirementId', 'requirementCode title estimatedEffort status')
      .populate('requestedBy', 'name email role')
      .populate('reviewedBy', 'name email role')
      .populate('developerEstimateBy', 'name email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ChangeRequest.countDocuments(query)
  ]);

  res.json({
    success: true,
    data: items,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) }
  });
});

exports.createChangeRequest = asyncHandler(async (req, res) => {
  const {
    projectId,
    requirementId,
    title,
    description,
    reason,
    justification,
    expectedOutcome,
    priority,
    requestedCompletionDate,
    changeType,
    estimatedEffort,
    requestedBudgetIncrease,
    proposedRequirementData
  } = req.body;

  if (!projectId || !title || !description || !reason || !justification) {
    throw new ApiError(400, 'projectId, title, description, reason, and justification are required.');
  }

  const project = await Project.findById(projectId);
  if (!project) {
    throw new ApiError(404, 'Project not found.');
  }
  if (!userHasProjectAccess(req.user, project)) {
    throw new ApiError(403, 'You do not have access to submit change requests on this project.');
  }

  let linkedRequirement = null;
  if (requirementId) {
    linkedRequirement = await Requirement.findOne({ _id: requirementId, projectId: project._id });
    if (!linkedRequirement) {
      throw new ApiError(404, 'Referenced requirement not found in this project.');
    }
  }

  // Scope creep detection: infer changeType if not explicitly provided
  let detectedChangeType = changeType;
  if (!detectedChangeType || !CHANGE_TYPES.includes(detectedChangeType)) {
    if (!linkedRequirement && requestedCompletionDate && !estimatedEffort) {
      detectedChangeType = 'Deadline Extension';
    } else if (!linkedRequirement && Number(requestedBudgetIncrease || 0) > 0 && !estimatedEffort) {
      detectedChangeType = 'Budget Expansion';
    } else if (!linkedRequirement) {
      detectedChangeType = 'New Feature Addition';
    } else if (Number(estimatedEffort || 0) > Number(linkedRequirement.estimatedEffort || 0)) {
      detectedChangeType = 'Requirement Expansion';
    } else {
      detectedChangeType = 'Requirement Modification';
    }
  }

  const attachments = (req.files || []).map((f) => ({
    originalName: f.originalname,
    filename: f.filename,
    mimeType: f.mimetype,
    size: f.size,
    url: `/uploads/${f.filename}`
  }));

  const changeCode = await generateChangeCode(project._id);
  const initialEffort = Number(estimatedEffort || 0);
  const origEffort = linkedRequirement ? Number(linkedRequirement.estimatedEffort || 0) : 0;

  let parsedProposed = proposedRequirementData;
  if (typeof proposedRequirementData === 'string') {
    try {
      parsedProposed = JSON.parse(proposedRequirementData);
    } catch {
      parsedProposed = { title, description };
    }
  }

  const cr = new ChangeRequest({
    changeCode,
    projectId: project._id,
    requirementId: linkedRequirement ? linkedRequirement._id : null,
    requestedBy: req.user._id,
    title,
    description,
    reason,
    justification,
    expectedOutcome: expectedOutcome || '',
    priority: priority || 'Medium',
    requestedCompletionDate: requestedCompletionDate || null,
    attachments,
    changeType: detectedChangeType,
    proposedRequirementData: parsedProposed || {
      title,
      description,
      category: linkedRequirement?.category || 'Functional',
      priority: priority || 'Medium'
    },
    originalEstimatedEffort: origEffort,
    estimatedEffort: initialEffort,
    requestedBudgetIncrease: Number(requestedBudgetIncrease || 0),
    status: 'Submitted'
  });

  const impact = await computeChangeRequestImpact({
    changeRequest: cr,
    project,
    requirement: linkedRequirement
  });

  cr.additionalEffort = impact.additionalEffort;
  cr.estimatedCost = impact.additionalCost;
  cr.impactLevel = impact.impactLevel;
  cr.impactAnalysis = impact.impactAnalysis;

  await cr.save();

  await recordAudit({
    projectId: project._id,
    userId: req.user._id,
    action: 'CHANGE_REQUEST_SUBMITTED',
    entityType: 'ChangeRequest',
    entityId: cr._id,
    newValue: {
      changeCode: cr.changeCode,
      title: cr.title,
      changeType: cr.changeType,
      status: cr.status,
      impactLevel: cr.impactLevel
    },
    details: `Submitted ${cr.changeCode} (${cr.changeType}): "${cr.title}"`
  });

  await notifyUsers({
    userIds: [project.managerId, ...project.teamMembers],
    projectId: project._id,
    relatedEntityType: 'ChangeRequest',
    relatedEntityId: cr._id,
    message: `New ${cr.changeType} request ${cr.changeCode} ("${cr.title}") submitted on "${project.name}" by ${req.user.name}.`,
    type: 'CHANGE_SUBMITTED',
    excludeUserId: req.user._id
  });

  const populated = await ChangeRequest.findById(cr._id)
    .populate('projectId', 'name code')
    .populate('requirementId', 'requirementCode title estimatedEffort')
    .populate('requestedBy', 'name email role');

  res.status(201).json({ success: true, data: populated });
});

exports.getChangeRequestById = asyncHandler(async (req, res) => {
  const cr = await ChangeRequest.findById(req.params.id)
    .populate('projectId', 'name code managerId clientId teamMembers hourlyRate originalBudget currentBudget deadline originalDeadline baselineId')
    .populate('requirementId')
    .populate('requestedBy', 'name email role jobTitle')
    .populate('reviewedBy', 'name email role')
    .populate('developerEstimateBy', 'name email role')
    .lean();

  if (!cr) {
    throw new ApiError(404, 'Change request not found.');
  }
  if (!userHasProjectAccess(req.user, cr.projectId)) {
    throw new ApiError(403, 'You do not have access to this change request.');
  }

  const comments = await Comment.find({ changeRequestId: cr._id })
    .populate('userId', 'name email role jobTitle')
    .sort({ createdAt: 1 })
    .lean();

  res.json({ success: true, data: { ...cr, comments } });
});

exports.updateChangeRequest = asyncHandler(async (req, res) => {
  const cr = await ChangeRequest.findById(req.params.id);
  if (!cr) {
    throw new ApiError(404, 'Change request not found.');
  }

  const project = await Project.findById(cr.projectId);
  if (!project || !userHasProjectAccess(req.user, project)) {
    throw new ApiError(403, 'Access denied.');
  }

  if (['Approved', 'Rejected'].includes(cr.status)) {
    // Only allow PM/Admin to mark Approved -> Implemented
    const canMarkImplemented =
      cr.status === 'Approved' &&
      req.body.status === 'Implemented' &&
      (req.user.role === 'Admin' ||
        (req.user.role === 'Project Manager' && String(project.managerId) === String(req.user._id)));

    if (!canMarkImplemented) {
      throw new ApiError(400, `Change request is already ${cr.status} and cannot be edited.`);
    }
    cr.status = 'Implemented';
    await cr.save();
    await recordAudit({
      projectId: project._id,
      userId: req.user._id,
      action: 'CHANGE_REQUEST_IMPLEMENTED',
      entityType: 'ChangeRequest',
      entityId: cr._id,
      previousValue: { status: 'Approved' },
      newValue: { status: 'Implemented' },
      details: `Marked ${cr.changeCode} as Implemented`
    });
    return res.json({ success: true, data: cr });
  }

  const previousValue = {
    status: cr.status,
    estimatedEffort: cr.estimatedEffort,
    impactLevel: cr.impactLevel
  };

  const isManagerOrAdmin =
    req.user.role === 'Admin' ||
    (req.user.role === 'Project Manager' && String(project.managerId) === String(req.user._id));
  const isDeveloper = req.user.role === 'Developer';

  // Developer effort estimate submission
  if (req.body.estimatedEffort !== undefined && (isDeveloper || isManagerOrAdmin)) {
    cr.estimatedEffort = Number(req.body.estimatedEffort);
    cr.developerEstimateBy = req.user._id;
    cr.developerEstimateNotes = req.body.developerEstimateNotes || cr.developerEstimateNotes;
    cr.estimatedByDevAt = new Date();
    if (cr.status === 'Submitted' || cr.status === 'Under Review') {
      cr.status = 'Impact Analysis';
    }
  }

  if (isManagerOrAdmin) {
    if (req.body.status && ['Submitted', 'Under Review', 'Impact Analysis'].includes(req.body.status)) {
      cr.status = req.body.status;
    }
    if (req.body.priority) cr.priority = req.body.priority;
    if (req.body.changeType && CHANGE_TYPES.includes(req.body.changeType)) {
      cr.changeType = req.body.changeType;
    }
    if (req.body.requestedBudgetIncrease !== undefined) {
      cr.requestedBudgetIncrease = Number(req.body.requestedBudgetIncrease);
    }
  }

  const requirement = cr.requirementId ? await Requirement.findById(cr.requirementId) : null;
  const impact = await computeChangeRequestImpact({
    changeRequest: cr,
    project,
    requirement
  });

  cr.additionalEffort = impact.additionalEffort;
  cr.estimatedCost = impact.additionalCost;
  cr.impactLevel = impact.impactLevel;
  cr.impactAnalysis = impact.impactAnalysis;

  await cr.save();

  await recordAudit({
    projectId: project._id,
    userId: req.user._id,
    action: req.body.estimatedEffort !== undefined ? 'CHANGE_REQUEST_ESTIMATED' : 'CHANGE_REQUEST_UPDATED',
    entityType: 'ChangeRequest',
    entityId: cr._id,
    previousValue,
    newValue: {
      status: cr.status,
      estimatedEffort: cr.estimatedEffort,
      additionalEffort: cr.additionalEffort,
      impactLevel: cr.impactLevel
    },
    details: `${req.user.name} updated ${cr.changeCode}`
  });

  if (req.body.estimatedEffort !== undefined) {
    await notifyUsers({
      userIds: [project.managerId],
      projectId: project._id,
      relatedEntityType: 'ChangeRequest',
      relatedEntityId: cr._id,
      message: `${req.user.name} submitted technical effort estimate (${cr.estimatedEffort} hrs, ${cr.impactLevel} impact) for ${cr.changeCode}.`,
      type: 'CHANGE_ESTIMATED',
      excludeUserId: req.user._id
    });
  }

  const populated = await ChangeRequest.findById(cr._id)
    .populate('projectId', 'name code')
    .populate('requirementId', 'requirementCode title estimatedEffort')
    .populate('requestedBy', 'name email role')
    .populate('developerEstimateBy', 'name email role');

  res.json({ success: true, data: populated });
});

exports.analyzeChangeRequest = asyncHandler(async (req, res) => {
  const cr = await ChangeRequest.findById(req.params.id);
  if (!cr) {
    throw new ApiError(404, 'Change request not found.');
  }
  const project = await Project.findById(cr.projectId);
  if (!project || !userHasProjectAccess(req.user, project)) {
    throw new ApiError(403, 'Access denied.');
  }

  const requirement = cr.requirementId ? await Requirement.findById(cr.requirementId) : null;
  const impact = await computeChangeRequestImpact({
    changeRequest: cr,
    project,
    requirement
  });

  cr.additionalEffort = impact.additionalEffort;
  cr.estimatedCost = impact.additionalCost;
  cr.impactLevel = impact.impactLevel;
  cr.impactAnalysis = impact.impactAnalysis;
  if (cr.status === 'Submitted' || cr.status === 'Under Review') {
    cr.status = 'Impact Analysis';
  }
  await cr.save();

  res.json({ success: true, data: cr });
});

exports.approveChangeRequest = asyncHandler(async (req, res) => {
  const cr = await ChangeRequest.findById(req.params.id);
  if (!cr) {
    throw new ApiError(404, 'Change request not found.');
  }

  const project = await Project.findById(cr.projectId);
  if (!project) {
    throw new ApiError(404, 'Project not found.');
  }

  const isManagerOrAdmin =
    req.user.role === 'Admin' ||
    (req.user.role === 'Project Manager' && String(project.managerId) === String(req.user._id));
  if (!isManagerOrAdmin) {
    throw new ApiError(403, 'Only the assigned Project Manager or an Admin can approve change requests.');
  }

  if (cr.status === 'Approved' || cr.status === 'Implemented') {
    throw new ApiError(400, 'Change request is already approved.');
  }
  if (cr.status === 'Rejected') {
    throw new ApiError(400, 'Rejected change requests cannot be approved.');
  }

  const linkedRequirement = cr.requirementId ? await Requirement.findById(cr.requirementId) : null;
  const impact = await computeChangeRequestImpact({
    changeRequest: cr,
    project,
    requirement: linkedRequirement
  });

  cr.additionalEffort = impact.additionalEffort;
  cr.estimatedCost = impact.additionalCost;
  cr.impactLevel = impact.impactLevel;
  cr.impactAnalysis = impact.impactAnalysis;

  const previousProjectBudget = project.currentBudget;
  const previousProjectDeadline = project.deadline;

  let affectedRequirement = linkedRequirement;

  // Apply approved change to revised scope (never mutates immutable ScopeBaseline!)
  if (cr.changeType === 'New Feature Addition') {
    const reqCount = await Requirement.countDocuments({ projectId: project._id });
    let nextNum = reqCount + 1;
    let code = `REQ-${String(nextNum).padStart(3, '0')}`;
    while (await Requirement.exists({ projectId: project._id, requirementCode: code })) {
      nextNum += 1;
      code = `REQ-${String(nextNum).padStart(3, '0')}`;
    }

    affectedRequirement = await Requirement.create({
      projectId: project._id,
      requirementCode: code,
      title: cr.proposedRequirementData?.title || cr.title,
      description: cr.proposedRequirementData?.description || cr.description,
      category: cr.proposedRequirementData?.category || 'Functional',
      priority: cr.proposedRequirementData?.priority || cr.priority || 'Medium',
      estimatedEffort: Number(cr.estimatedEffort || 0),
      acceptanceCriteria: cr.proposedRequirementData?.acceptanceCriteria || [],
      version: 1,
      status: 'Approved',
      isBaselineItem: false,
      createdBy: cr.requestedBy
    });

    cr.requirementId = affectedRequirement._id;

    await RequirementVersion.create({
      requirementId: affectedRequirement._id,
      projectId: project._id,
      versionNumber: 1,
      previousData: null,
      updatedData: {
        title: affectedRequirement.title,
        description: affectedRequirement.description,
        estimatedEffort: affectedRequirement.estimatedEffort,
        status: affectedRequirement.status
      },
      changeRequestId: cr._id,
      changeSummary: `Added via approved Change Request ${cr.changeCode}`,
      modifiedBy: req.user._id
    });
  } else if (
    (cr.changeType === 'Requirement Expansion' || cr.changeType === 'Requirement Modification') &&
    linkedRequirement
  ) {
    const previousData = {
      title: linkedRequirement.title,
      description: linkedRequirement.description,
      category: linkedRequirement.category,
      priority: linkedRequirement.priority,
      estimatedEffort: linkedRequirement.estimatedEffort,
      acceptanceCriteria: linkedRequirement.acceptanceCriteria,
      status: linkedRequirement.status
    };

    if (cr.proposedRequirementData?.title) linkedRequirement.title = cr.proposedRequirementData.title;
    if (cr.proposedRequirementData?.description) {
      linkedRequirement.description = cr.proposedRequirementData.description;
    } else {
      linkedRequirement.description = `${linkedRequirement.description}\n\n[Approved ${cr.changeCode}]: ${cr.description}`;
    }
    if (Array.isArray(cr.proposedRequirementData?.acceptanceCriteria) && cr.proposedRequirementData.acceptanceCriteria.length > 0) {
      linkedRequirement.acceptanceCriteria = cr.proposedRequirementData.acceptanceCriteria;
    }
    if (cr.estimatedEffort > 0) {
      linkedRequirement.estimatedEffort = Number(cr.estimatedEffort);
    }
    linkedRequirement.status = 'Modified';
    linkedRequirement.version += 1;
    await linkedRequirement.save();

    await RequirementVersion.create({
      requirementId: linkedRequirement._id,
      projectId: project._id,
      versionNumber: linkedRequirement.version,
      previousData,
      updatedData: {
        title: linkedRequirement.title,
        description: linkedRequirement.description,
        estimatedEffort: linkedRequirement.estimatedEffort,
        acceptanceCriteria: linkedRequirement.acceptanceCriteria,
        status: linkedRequirement.status
      },
      changeRequestId: cr._id,
      changeSummary: `Updated via approved ${cr.changeType} (${cr.changeCode})`,
      modifiedBy: req.user._id
    });
  } else if (cr.changeType === 'Requirement Removal' && linkedRequirement) {
    const previousData = {
      title: linkedRequirement.title,
      estimatedEffort: linkedRequirement.estimatedEffort,
      status: linkedRequirement.status
    };
    linkedRequirement.status = 'Removed';
    linkedRequirement.estimatedEffort = 0;
    linkedRequirement.version += 1;
    await linkedRequirement.save();

    await RequirementVersion.create({
      requirementId: linkedRequirement._id,
      projectId: project._id,
      versionNumber: linkedRequirement.version,
      previousData,
      updatedData: {
        title: linkedRequirement.title,
        estimatedEffort: 0,
        status: 'Removed'
      },
      changeRequestId: cr._id,
      changeSummary: `Removed from current approved scope via ${cr.changeCode}`,
      modifiedBy: req.user._id
    });
  }

  // Update project budget & deadline if impacted
  if (cr.estimatedCost !== 0) {
    project.currentBudget = Math.max(0, Number(project.currentBudget || project.originalBudget) + Number(cr.estimatedCost));
  }
  if (cr.changeType === 'Deadline Extension' && cr.requestedCompletionDate) {
    const reqDate = new Date(cr.requestedCompletionDate);
    if (reqDate > new Date(project.deadline)) {
      project.deadline = reqDate;
    }
  } else if (impact.impactAnalysis?.time?.estimatedDelayDays > 0 && impact.impactAnalysis?.time?.revisedCompletionDate) {
    const revDate = new Date(impact.impactAnalysis.time.revisedCompletionDate);
    if (revDate > new Date(project.deadline)) {
      project.deadline = revDate;
    }
  }
  await project.save();

  cr.status = 'Approved';
  cr.reviewedBy = req.user._id;
  cr.reviewNotes = req.body.reviewNotes || 'Approved by project manager.';
  cr.reviewedAt = new Date();
  await cr.save();

  await recordAudit({
    projectId: project._id,
    userId: req.user._id,
    action: 'CHANGE_REQUEST_APPROVED',
    entityType: 'ChangeRequest',
    entityId: cr._id,
    previousValue: {
      status: 'Impact Analysis',
      projectBudget: previousProjectBudget,
      projectDeadline: previousProjectDeadline
    },
    newValue: {
      status: 'Approved',
      additionalEffort: cr.additionalEffort,
      estimatedCost: cr.estimatedCost,
      projectBudget: project.currentBudget,
      projectDeadline: project.deadline
    },
    details: `Approved ${cr.changeCode} ("${cr.title}") — ${cr.additionalEffort >= 0 ? '+' : ''}${cr.additionalEffort} hrs, $${cr.estimatedCost}`
  });

  await notifyUsers({
    userIds: [cr.requestedBy, ...project.teamMembers],
    projectId: project._id,
    relatedEntityType: 'ChangeRequest',
    relatedEntityId: cr._id,
    message: `Change Request ${cr.changeCode} ("${cr.title}") was APPROVED on "${project.name}".`,
    type: 'CHANGE_APPROVED',
    excludeUserId: req.user._id
  });

  const scopeMetrics = await checkAndNotifyHighScopeCreep(project._id);

  res.json({
    success: true,
    data: cr,
    affectedRequirement,
    scopeMetrics
  });
});

exports.rejectChangeRequest = asyncHandler(async (req, res) => {
  const cr = await ChangeRequest.findById(req.params.id);
  if (!cr) {
    throw new ApiError(404, 'Change request not found.');
  }

  const project = await Project.findById(cr.projectId);
  if (!project) {
    throw new ApiError(404, 'Project not found.');
  }

  const isManagerOrAdmin =
    req.user.role === 'Admin' ||
    (req.user.role === 'Project Manager' && String(project.managerId) === String(req.user._id));
  if (!isManagerOrAdmin) {
    throw new ApiError(403, 'Only the assigned Project Manager or an Admin can reject change requests.');
  }

  if (cr.status === 'Approved' || cr.status === 'Implemented') {
    throw new ApiError(400, 'Approved change requests cannot be rejected.');
  }
  if (cr.status === 'Rejected') {
    throw new ApiError(400, 'Change request is already rejected.');
  }

  const prevStatus = cr.status;
  cr.status = 'Rejected';
  cr.reviewedBy = req.user._id;
  cr.reviewNotes = req.body.reviewNotes || 'Rejected after scope & impact review.';
  cr.reviewedAt = new Date();
  await cr.save();

  await recordAudit({
    projectId: project._id,
    userId: req.user._id,
    action: 'CHANGE_REQUEST_REJECTED',
    entityType: 'ChangeRequest',
    entityId: cr._id,
    previousValue: { status: prevStatus },
    newValue: { status: 'Rejected', reviewNotes: cr.reviewNotes },
    details: `Rejected ${cr.changeCode} ("${cr.title}") — approved scope remains unchanged.`
  });

  await notifyUsers({
    userIds: [cr.requestedBy, ...project.teamMembers],
    projectId: project._id,
    relatedEntityType: 'ChangeRequest',
    relatedEntityId: cr._id,
    message: `Change Request ${cr.changeCode} ("${cr.title}") was REJECTED on "${project.name}".`,
    type: 'CHANGE_REJECTED',
    excludeUserId: req.user._id
  });

  res.json({ success: true, data: cr });
});
