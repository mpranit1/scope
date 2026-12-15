const { Task, TASK_STATUSES } = require('../models/Task');
const { Project } = require('../models/Project');
const { ApiError, asyncHandler } = require('../utils/apiError');
const { getAccessibleProjectFilter, userHasProjectAccess } = require('../middleware/projectAccess');
const { recordAudit } = require('../services/auditService');
const { notifyUsers } = require('../services/notificationService');

exports.listAccessibleTasks = asyncHandler(async (req, res) => {
  const projectFilter = getAccessibleProjectFilter(req.user);
  const accessibleProjects = await Project.find(projectFilter).select('_id').lean();
  const projectIds = accessibleProjects.map((p) => p._id);

  const query = { projectId: { $in: projectIds } };
  if (req.query.projectId) query.projectId = req.query.projectId;
  if (req.query.status && TASK_STATUSES.includes(req.query.status)) query.status = req.query.status;
  if (req.query.assignedTo) query.assignedTo = req.query.assignedTo;
  if (req.query.priority) query.priority = req.query.priority;

  const tasks = await Task.find(query)
    .populate('projectId', 'name code')
    .populate('requirementId', 'requirementCode title')
    .populate('assignedTo', 'name email role')
    .populate('createdBy', 'name email role')
    .populate('comments.userId', 'name role')
    .sort({ createdAt: -1 })
    .lean();

  res.json({ success: true, data: tasks });
});

exports.listProjectTasks = asyncHandler(async (req, res) => {
  const query = { projectId: req.project._id };
  if (req.query.status && TASK_STATUSES.includes(req.query.status)) query.status = req.query.status;
  if (req.query.assignedTo) query.assignedTo = req.query.assignedTo;

  const tasks = await Task.find(query)
    .populate('requirementId', 'requirementCode title')
    .populate('assignedTo', 'name email role')
    .populate('createdBy', 'name email role')
    .populate('comments.userId', 'name role')
    .sort({ createdAt: -1 })
    .lean();

  res.json({ success: true, data: tasks });
});

exports.createTask = asyncHandler(async (req, res) => {
  const { title, description, requirementId, assignedTo, priority, status, dueDate, estimatedEffort } = req.body;
  if (!title) {
    throw new ApiError(400, 'Task title is required.');
  }

  const task = await Task.create({
    projectId: req.project._id,
    requirementId: requirementId || null,
    assignedTo: assignedTo || null,
    createdBy: req.user._id,
    title,
    description: description || '',
    priority: priority || 'Medium',
    status: status && TASK_STATUSES.includes(status) ? status : 'To Do',
    dueDate: dueDate || null,
    estimatedEffort: Number(estimatedEffort || 4)
  });

  await recordAudit({
    projectId: req.project._id,
    userId: req.user._id,
    action: 'TASK_CREATED',
    entityType: 'Task',
    entityId: task._id,
    newValue: { title: task.title, status: task.status, assignedTo: task.assignedTo },
    details: `Created task "${task.title}"`
  });

  if (assignedTo) {
    await notifyUsers({
      userIds: [assignedTo],
      projectId: req.project._id,
      relatedEntityType: 'Task',
      relatedEntityId: task._id,
      message: `You were assigned task "${task.title}" in "${req.project.name}".`,
      type: 'TASK_ASSIGNED',
      excludeUserId: req.user._id
    });
  }

  const populated = await Task.findById(task._id)
    .populate('projectId', 'name code')
    .populate('requirementId', 'requirementCode title')
    .populate('assignedTo', 'name email role')
    .populate('createdBy', 'name email role');

  res.status(201).json({ success: true, data: populated });
});

exports.updateTask = asyncHandler(async (req, res) => {
  const task = await Task.findById(req.params.id);
  if (!task) {
    throw new ApiError(404, 'Task not found.');
  }

  const project = await Project.findById(task.projectId);
  if (!project || !userHasProjectAccess(req.user, project)) {
    throw new ApiError(403, 'Access denied.');
  }
  if (req.user.role === 'Client') {
    throw new ApiError(403, 'Clients cannot modify development tasks.');
  }

  const previousStatus = task.status;
  const previousAssignee = task.assignedTo ? String(task.assignedTo) : null;

  const fields = ['title', 'description', 'priority', 'status', 'dueDate', 'estimatedEffort', 'actualEffort', 'blockerReason', 'progressNotes', 'assignedTo', 'requirementId'];
  for (const field of fields) {
    if (req.body[field] !== undefined) {
      if (field === 'status' && !TASK_STATUSES.includes(req.body.status)) {
        throw new ApiError(400, `Invalid task status: ${req.body.status}`);
      }
      task[field] = req.body[field];
    }
  }

  if (req.body.comment) {
    task.comments.push({
      userId: req.user._id,
      message: req.body.comment
    });
  }

  await task.save();

  if (task.status !== previousStatus) {
    await recordAudit({
      projectId: project._id,
      userId: req.user._id,
      action: 'TASK_STATUS_UPDATED',
      entityType: 'Task',
      entityId: task._id,
      previousValue: { status: previousStatus },
      newValue: { status: task.status, blockerReason: task.blockerReason },
      details: `Moved task "${task.title}" from ${previousStatus} to ${task.status}`
    });
  }

  if (task.assignedTo && String(task.assignedTo) !== previousAssignee) {
    await notifyUsers({
      userIds: [task.assignedTo],
      projectId: project._id,
      relatedEntityType: 'Task',
      relatedEntityId: task._id,
      message: `Task "${task.title}" was assigned to you in "${project.name}".`,
      type: 'TASK_ASSIGNED',
      excludeUserId: req.user._id
    });
  }

  if (task.status === 'Blocked' && previousStatus !== 'Blocked') {
    await notifyUsers({
      userIds: [project.managerId],
      projectId: project._id,
      relatedEntityType: 'Task',
      relatedEntityId: task._id,
      message: `Task "${task.title}" is BLOCKED on "${project.name}": ${task.blockerReason || 'No reason provided'}.`,
      type: 'TASK_BLOCKED',
      excludeUserId: req.user._id
    });
  }

  const populated = await Task.findById(task._id)
    .populate('projectId', 'name code')
    .populate('requirementId', 'requirementCode title')
    .populate('assignedTo', 'name email role')
    .populate('createdBy', 'name email role')
    .populate('comments.userId', 'name role');

  res.json({ success: true, data: populated });
});

exports.deleteTask = asyncHandler(async (req, res) => {
  const task = await Task.findById(req.params.id);
  if (!task) {
    throw new ApiError(404, 'Task not found.');
  }
  const project = await Project.findById(task.projectId);
  if (!project) throw new ApiError(404, 'Project not found.');
  if (
    req.user.role !== 'Admin' &&
    !(req.user.role === 'Project Manager' && String(project.managerId) === String(req.user._id))
  ) {
    throw new ApiError(403, 'Only Project Managers or Admins can delete tasks.');
  }

  await Task.deleteOne({ _id: task._id });
  res.json({ success: true, message: 'Task deleted.' });
});
