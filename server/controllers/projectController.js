const { Project, PROJECT_STATUSES } = require('../models/Project');
const { Requirement } = require('../models/Requirement');
const { ScopeBaseline } = require('../models/ScopeBaseline');
const { RequirementVersion } = require('../models/RequirementVersion');
const { ChangeRequest } = require('../models/ChangeRequest');
const { Comment } = require('../models/Comment');
const { Task } = require('../models/Task');
const { SystemSetting } = require('../models/SystemSetting');
const { ApiError, asyncHandler } = require('../utils/apiError');
const { parsePagination } = require('../utils/sanitize');
const { getAccessibleProjectFilter, userHasProjectAccess } = require('../middleware/projectAccess');
const { calculateProjectScopeMetrics } = require('../services/scopeCalculationService');
const { recordAudit } = require('../services/auditService');
const { notifyUsers } = require('../services/notificationService');

exports.listProjects = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const accessFilter = getAccessibleProjectFilter(req.user);
  const query = { ...accessFilter };

  if (req.query.status && PROJECT_STATUSES.includes(req.query.status)) {
    query.status = req.query.status;
  }
  if (req.query.priority) {
    query.priority = req.query.priority;
  }
  if (req.query.search) {
    const rx = new RegExp(req.query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    query.$and = [{ $or: [{ name: rx }, { description: rx }, { clientOrganization: rx }, { code: rx }] }];
  }

  const [projects, total] = await Promise.all([
    Project.find(query)
      .populate('managerId', 'name email role jobTitle')
      .populate('clientId', 'name email role jobTitle')
      .populate('teamMembers', 'name email role jobTitle weeklyCapacityHours')
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Project.countDocuments(query)
  ]);

  const enriched = await Promise.all(
    projects.map(async (p) => {
      const [metrics, tasksTotal, tasksCompleted] = await Promise.all([
        calculateProjectScopeMetrics(p._id),
        Task.countDocuments({ projectId: p._id }),
        Task.countDocuments({ projectId: p._id, status: 'Completed' })
      ]);
      return {
        ...p,
        scopeMetrics: metrics,
        taskProgress: {
          total: tasksTotal,
          completed: tasksCompleted,
          percentage: tasksTotal > 0 ? Math.round((tasksCompleted / tasksTotal) * 100) : 0
        }
      };
    })
  );

  res.json({
    success: true,
    data: enriched,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) }
  });
});

exports.createProject = asyncHandler(async (req, res) => {
  const {
    name,
    description,
    clientId,
    clientOrganization,
    managerId,
    teamMembers = [],
    startDate,
    deadline,
    originalBudget,
    hourlyRate,
    priority,
    objectives = [],
    status,
    highCreepThresholdPct
  } = req.body;

  if (!name || !description || !clientId || !startDate || !deadline || originalBudget === undefined) {
    throw new ApiError(400, 'Name, description, client, startDate, deadline, and originalBudget are required.');
  }

  const settings = await SystemSetting.findOne({ key: 'global' }).lean();
  const effectiveManagerId = req.user.role === 'Admin' && managerId ? managerId : req.user._id;
  const uniqueTeam = [...new Set([...teamMembers.map(String), String(effectiveManagerId), String(clientId)])];

  const project = await Project.create({
    name,
    description,
    clientId,
    clientOrganization: clientOrganization || '',
    managerId: effectiveManagerId,
    teamMembers: uniqueTeam,
    startDate,
    deadline,
    originalDeadline: deadline,
    originalBudget: Number(originalBudget),
    currentBudget: Number(originalBudget),
    hourlyRate: Number(hourlyRate || settings?.defaultHourlyRate || 85),
    priority: priority || 'Medium',
    objectives: Array.isArray(objectives) ? objectives : [],
    status: status || 'Planning',
    highCreepThresholdPct: Number(highCreepThresholdPct || settings?.highScopeCreepThresholdPct || 25)
  });

  await recordAudit({
    projectId: project._id,
    userId: req.user._id,
    action: 'PROJECT_CREATED',
    entityType: 'Project',
    entityId: project._id,
    newValue: {
      name: project.name,
      originalBudget: project.originalBudget,
      deadline: project.deadline,
      status: project.status
    },
    details: `Created project "${project.name}"`
  });

  await notifyUsers({
    userIds: uniqueTeam,
    projectId: project._id,
    relatedEntityType: 'Project',
    relatedEntityId: project._id,
    message: `You have been added to project "${project.name}".`,
    type: 'SYSTEM',
    excludeUserId: req.user._id
  });

  const populated = await Project.findById(project._id)
    .populate('managerId', 'name email role')
    .populate('clientId', 'name email role')
    .populate('teamMembers', 'name email role jobTitle');

  res.status(201).json({ success: true, data: populated });
});

exports.getProjectById = asyncHandler(async (req, res) => {
  const project = await Project.findById(req.params.id)
    .populate('managerId', 'name email role jobTitle')
    .populate('clientId', 'name email role jobTitle')
    .populate('teamMembers', 'name email role jobTitle weeklyCapacityHours')
    .populate('baselineId')
    .lean();

  if (!project) {
    throw new ApiError(404, 'Project not found.');
  }
  if (!userHasProjectAccess(req.user, project)) {
    throw new ApiError(403, 'You do not have access to this project.');
  }

  const [scopeMetrics, tasks, baselines] = await Promise.all([
    calculateProjectScopeMetrics(project._id),
    Task.find({ projectId: project._id }).lean(),
    ScopeBaseline.find({ projectId: project._id }).populate('approvedBy', 'name email').sort({ baselineVersion: 1 }).lean()
  ]);

  const completedTasks = tasks.filter((t) => t.status === 'Completed').length;

  res.json({
    success: true,
    data: {
      ...project,
      scopeMetrics,
      baselines,
      taskProgress: {
        total: tasks.length,
        completed: completedTasks,
        blocked: tasks.filter((t) => t.status === 'Blocked').length,
        percentage: tasks.length > 0 ? Math.round((completedTasks / tasks.length) * 100) : 0
      }
    }
  });
});

exports.updateProject = asyncHandler(async (req, res) => {
  const project = req.project;
  const previousValue = {
    name: project.name,
    status: project.status,
    priority: project.priority,
    deadline: project.deadline,
    teamMembers: project.teamMembers
  };

  const updatable = [
    'name',
    'description',
    'clientOrganization',
    'status',
    'priority',
    'objectives',
    'hourlyRate',
    'highCreepThresholdPct',
    'startDate',
    'deadline'
  ];

  for (const field of updatable) {
    if (req.body[field] !== undefined) {
      project[field] = req.body[field];
    }
  }

  if (Array.isArray(req.body.teamMembers)) {
    project.teamMembers = [
      ...new Set([...req.body.teamMembers.map(String), String(project.managerId), String(project.clientId)])
    ];
  }
  if (req.user.role === 'Admin' && req.body.managerId) {
    project.managerId = req.body.managerId;
  }

  await project.save();

  await recordAudit({
    projectId: project._id,
    userId: req.user._id,
    action: 'PROJECT_UPDATED',
    entityType: 'Project',
    entityId: project._id,
    previousValue,
    newValue: {
      name: project.name,
      status: project.status,
      priority: project.priority,
      deadline: project.deadline
    },
    details: `Updated project settings for "${project.name}"`
  });

  const populated = await Project.findById(project._id)
    .populate('managerId', 'name email role')
    .populate('clientId', 'name email role')
    .populate('teamMembers', 'name email role jobTitle weeklyCapacityHours');

  res.json({ success: true, data: populated });
});

exports.deleteProject = asyncHandler(async (req, res) => {
  const project = req.project;
  await recordAudit({
    projectId: project._id,
    userId: req.user._id,
    action: 'PROJECT_DELETED',
    entityType: 'Project',
    entityId: project._id,
    previousValue: { name: project.name, status: project.status },
    details: `Deleted project "${project.name}"`
  });

  await Promise.all([
    Requirement.deleteMany({ projectId: project._id }),
    ChangeRequest.deleteMany({ projectId: project._id }),
    Task.deleteMany({ projectId: project._id }),
    Comment.deleteMany({ projectId: project._id }),
    Project.deleteOne({ _id: project._id })
  ]);

  res.json({ success: true, message: 'Project deleted successfully.' });
});

/**
 * Locks the immutable initial Scope Baseline (PRD 3.3 & 13).
 * Never overwrites an existing baseline!
 */
exports.lockScopeBaseline = asyncHandler(async (req, res) => {
  const project = req.project;

  const existingBaseline = await ScopeBaseline.findOne({ projectId: project._id }).sort({ baselineVersion: 1 });
  if (existingBaseline) {
    throw new ApiError(
      409,
      'An initial Scope Baseline is already locked for this project and cannot be overwritten. Use Change Requests to modify scope.'
    );
  }

  const requirements = await Requirement.find({
    projectId: project._id,
    status: { $in: ['Draft', 'Approved'] }
  });

  if (requirements.length === 0) {
    throw new ApiError(400, 'Add at least one requirement before locking the initial Scope Baseline.');
  }

  // Approve draft baseline requirements atomically
  for (const r of requirements) {
    if (r.status === 'Draft') {
      r.status = 'Approved';
    }
    r.isBaselineItem = true;
    await r.save();
  }

  const snapshot = requirements.map((r) => ({
    requirementId: r._id,
    requirementCode: r.requirementCode,
    title: r.title,
    description: r.description,
    category: r.category,
    priority: r.priority,
    estimatedEffort: Number(r.estimatedEffort || 0),
    acceptanceCriteria: r.acceptanceCriteria || [],
    version: r.version || 1
  }));

  const totalEstimatedEffort = snapshot.reduce((sum, item) => sum + item.estimatedEffort, 0);

  const baseline = await ScopeBaseline.create({
    projectId: project._id,
    baselineVersion: 1,
    approvedRequirementsSnapshot: snapshot,
    totalEstimatedEffort,
    baselineBudget: Number(project.originalBudget || 0),
    baselineDeadline: project.originalDeadline || project.deadline,
    approvedBy: req.user._id,
    notes: req.body.notes || 'Initial approved project scope baseline'
  });

  project.baselineId = baseline._id;
  if (project.status === 'Planning') {
    project.status = 'Active';
  }
  await project.save();

  await recordAudit({
    projectId: project._id,
    userId: req.user._id,
    action: 'SCOPE_BASELINE_LOCKED',
    entityType: 'ScopeBaseline',
    entityId: baseline._id,
    newValue: {
      baselineVersion: 1,
      requirementCount: snapshot.length,
      totalEstimatedEffort,
      baselineBudget: baseline.baselineBudget
    },
    details: `Locked immutable Scope Baseline v1 (${snapshot.length} requirements, ${totalEstimatedEffort} hrs)`
  });

  await notifyUsers({
    userIds: project.teamMembers,
    projectId: project._id,
    relatedEntityType: 'ScopeBaseline',
    relatedEntityId: baseline._id,
    message: `Scope Baseline v1 locked for "${project.name}" (${snapshot.length} requirements, ${totalEstimatedEffort} hrs). Future scope additions require a Change Request.`,
    type: 'BASELINE_LOCKED',
    excludeUserId: req.user._id
  });

  res.status(201).json({ success: true, data: baseline });
});

exports.getProjectBaselines = asyncHandler(async (req, res) => {
  const baselines = await ScopeBaseline.find({ projectId: req.project._id })
    .populate('approvedBy', 'name email role')
    .sort({ baselineVersion: 1 })
    .lean();
  res.json({ success: true, data: baselines });
});

exports.getProjectImpactSummary = asyncHandler(async (req, res) => {
  const project = req.project;
  const [metrics, changeRequests] = await Promise.all([
    calculateProjectScopeMetrics(project._id),
    ChangeRequest.find({ projectId: project._id })
      .populate('requestedBy', 'name email role')
      .populate('requirementId', 'requirementCode title')
      .sort({ createdAt: -1 })
      .lean()
  ]);

  res.json({
    success: true,
    data: {
      project: {
        _id: project._id,
        name: project.name,
        originalBudget: project.originalBudget,
        currentBudget: project.currentBudget,
        originalDeadline: project.originalDeadline,
        deadline: project.deadline,
        hourlyRate: project.hourlyRate
      },
      scopeMetrics: metrics,
      changeRequests
    }
  });
});

exports.getProjectComments = asyncHandler(async (req, res) => {
  const filter = { projectId: req.project._id };
  if (req.query.changeRequestId) filter.changeRequestId = req.query.changeRequestId;
  else if (req.query.scope === 'project') filter.changeRequestId = null;

  const comments = await Comment.find(filter)
    .populate('userId', 'name email role jobTitle')
    .sort({ createdAt: 1 })
    .lean();

  res.json({ success: true, data: comments });
});

exports.addProjectComment = asyncHandler(async (req, res) => {
  const { message, changeRequestId, requirementId } = req.body;
  if (!message) {
    throw new ApiError(400, 'Comment message is required.');
  }

  const comment = await Comment.create({
    projectId: req.project._id,
    changeRequestId: changeRequestId || null,
    requirementId: requirementId || null,
    userId: req.user._id,
    message
  });

  await notifyUsers({
    userIds: req.project.teamMembers,
    projectId: req.project._id,
    relatedEntityType: changeRequestId ? 'ChangeRequest' : 'Project',
    relatedEntityId: changeRequestId || req.project._id,
    message: `${req.user.name} posted a comment in "${req.project.name}".`,
    type: 'COMMENT_ADDED',
    excludeUserId: req.user._id
  });

  const populated = await Comment.findById(comment._id).populate('userId', 'name email role jobTitle');
  res.status(201).json({ success: true, data: populated });
});
