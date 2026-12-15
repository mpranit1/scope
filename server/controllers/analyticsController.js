const { Project } = require('../models/Project');
const { Requirement } = require('../models/Requirement');
const { ChangeRequest } = require('../models/ChangeRequest');
const { Task } = require('../models/Task');
const { AuditLog } = require('../models/AuditLog');
const { asyncHandler } = require('../utils/apiError');
const { parsePagination } = require('../utils/sanitize');
const { getAccessibleProjectFilter } = require('../middleware/projectAccess');
const { calculateProjectScopeMetrics } = require('../services/scopeCalculationService');

exports.getDashboardSummary = asyncHandler(async (req, res) => {
  const projectFilter = getAccessibleProjectFilter(req.user);
  const projects = await Project.find(projectFilter)
    .populate('managerId', 'name email')
    .populate('clientId', 'name email')
    .lean();

  const projectIds = projects.map((p) => p._id);

  const [requirements, changeRequests, tasks, recentAudit] = await Promise.all([
    Requirement.find({ projectId: { $in: projectIds } }).lean(),
    ChangeRequest.find({ projectId: { $in: projectIds } })
      .populate('projectId', 'name code')
      .populate('requestedBy', 'name role')
      .sort({ createdAt: -1 })
      .lean(),
    Task.find({ projectId: { $in: projectIds } }).lean(),
    AuditLog.find({
      $or: [{ projectId: { $in: projectIds } }, ...(req.user.role === 'Admin' ? [{ projectId: null }] : [])]
    })
      .populate('userId', 'name role')
      .populate('projectId', 'name code')
      .sort({ timestamp: -1 })
      .limit(12)
      .lean()
  ]);

  const projectMetricsList = await Promise.all(
    projects.map((p) => calculateProjectScopeMetrics(p._id))
  );
  const validMetrics = projectMetricsList.filter(Boolean);

  const activeProjects = projects.filter((p) => p.status === 'Active').length;
  const approvedCRs = changeRequests.filter((c) => c.status === 'Approved' || c.status === 'Implemented');
  const rejectedCRs = changeRequests.filter((c) => c.status === 'Rejected');
  const pendingCRs = changeRequests.filter((c) =>
    ['Submitted', 'Under Review', 'Impact Analysis'].includes(c.status)
  );

  const growthValues = validMetrics
    .map((m) => m.scopeGrowthPercentage)
    .filter((v) => v !== null && !Number.isNaN(v));
  const avgScopeGrowthPct =
    growthValues.length > 0
      ? Number((growthValues.reduce((a, b) => a + b, 0) / growthValues.length).toFixed(2))
      : null;

  const estimatedAdditionalCost = approvedCRs.reduce((s, c) => s + Number(c.estimatedCost || 0), 0);
  const totalDeadlineDeviationDays = validMetrics.reduce(
    (s, m) => s + Math.max(0, Number(m.deadlineDeviationDays || 0)),
    0
  );

  // Charts:
  // 1. Change requests over time (grouped by month YYYY-MM)
  const crByMonthMap = new Map();
  for (const cr of changeRequests) {
    const dt = new Date(cr.createdAt);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    if (!crByMonthMap.has(key)) {
      crByMonthMap.set(key, { month: key, submitted: 0, approved: 0, rejected: 0, pending: 0 });
    }
    const bucket = crByMonthMap.get(key);
    bucket.submitted += 1;
    if (cr.status === 'Approved' || cr.status === 'Implemented') bucket.approved += 1;
    else if (cr.status === 'Rejected') bucket.rejected += 1;
    else bucket.pending += 1;
  }
  const changeRequestsOverTime = Array.from(crByMonthMap.values()).sort((a, b) =>
    a.month.localeCompare(b.month)
  );

  // 2. Approved vs Rejected vs Pending
  const approvalDistribution = [
    { name: 'Approved', value: approvedCRs.length },
    { name: 'Rejected', value: rejectedCRs.length },
    { name: 'Pending', value: pendingCRs.length }
  ];

  // 3. Project Scope Growth & Original vs Revised Budget
  const projectScopeComparison = validMetrics.map((m) => {
    const projectTasks = tasks.filter((t) => String(t.projectId) === m.projectId);
    const completed = projectTasks.filter((t) => t.status === 'Completed').length;
    return {
      projectId: m.projectId,
      name: m.projectName,
      baselineEffort: m.baselineEffort,
      currentApprovedEffort: m.currentApprovedEffort,
      scopeGrowthPercentage: m.scopeGrowthPercentage ?? 0,
      hasBaseline: m.hasBaseline,
      originalBudget: m.originalBudget,
      currentBudget: m.currentBudget,
      completionPct: projectTasks.length > 0 ? Math.round((completed / projectTasks.length) * 100) : 0,
      isHighScopeCreep: m.isHighScopeCreep
    };
  });

  // 4. Requirement Category Distribution
  const categoryMap = {};
  for (const r of requirements) {
    if (r.status === 'Removed' || r.status === 'Rejected') continue;
    categoryMap[r.category] = (categoryMap[r.category] || 0) + 1;
  }
  const requirementCategoryDistribution = Object.entries(categoryMap).map(([category, count]) => ({
    category,
    count
  }));

  // 5. Impact-Level Distribution
  const impactMap = { Low: 0, Medium: 0, High: 0, Critical: 0 };
  for (const cr of changeRequests) {
    if (impactMap[cr.impactLevel] !== undefined) {
      impactMap[cr.impactLevel] += 1;
    }
  }
  const impactLevelDistribution = Object.entries(impactMap).map(([level, count]) => ({
    level,
    count
  }));

  res.json({
    success: true,
    data: {
      kpis: {
        totalProjects: projects.length,
        activeProjects,
        totalRequirements: requirements.length,
        totalChangeRequests: changeRequests.length,
        approvedChanges: approvedCRs.length,
        rejectedChanges: rejectedCRs.length,
        pendingChanges: pendingCRs.length,
        avgScopeGrowthPct,
        estimatedAdditionalCost,
        totalDeadlineDeviationDays,
        totalTasks: tasks.length,
        completedTasks: tasks.filter((t) => t.status === 'Completed').length,
        blockedTasks: tasks.filter((t) => t.status === 'Blocked').length
      },
      charts: {
        changeRequestsOverTime,
        approvalDistribution,
        projectScopeComparison,
        requirementCategoryDistribution,
        impactLevelDistribution
      },
      recentChangeRequests: changeRequests.slice(0, 6),
      recentAudit
    }
  });
});

exports.getProjectAnalytics = asyncHandler(async (req, res) => {
  const project = req.project;
  const [metrics, requirements, changeRequests, tasks] = await Promise.all([
    calculateProjectScopeMetrics(project._id),
    Requirement.find({ projectId: project._id }).lean(),
    ChangeRequest.find({ projectId: project._id }).sort({ createdAt: 1 }).lean(),
    Task.find({ projectId: project._id }).lean()
  ]);

  const categoryMap = {};
  for (const r of requirements) {
    categoryMap[r.category] = (categoryMap[r.category] || 0) + 1;
  }

  const taskStatusMap = { 'To Do': 0, 'In Progress': 0, 'In Review': 0, Completed: 0, Blocked: 0 };
  for (const t of tasks) {
    if (taskStatusMap[t.status] !== undefined) taskStatusMap[t.status] += 1;
  }

  const impactMap = { Low: 0, Medium: 0, High: 0, Critical: 0 };
  for (const cr of changeRequests) {
    if (impactMap[cr.impactLevel] !== undefined) impactMap[cr.impactLevel] += 1;
  }

  res.json({
    success: true,
    data: {
      scopeMetrics: metrics,
      requirementCategories: Object.entries(categoryMap).map(([category, count]) => ({ category, count })),
      taskStatusDistribution: Object.entries(taskStatusMap).map(([status, count]) => ({ status, count })),
      impactLevelDistribution: Object.entries(impactMap).map(([level, count]) => ({ level, count })),
      changeTimeline: changeRequests.map((c) => ({
        changeCode: c.changeCode,
        title: c.title,
        status: c.status,
        additionalEffort: c.additionalEffort,
        estimatedCost: c.estimatedCost,
        createdAt: c.createdAt
      }))
    }
  });
});

exports.listAuditLogs = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const projectFilter = getAccessibleProjectFilter(req.user);
  const accessibleProjects = await Project.find(projectFilter).select('_id').lean();
  const projectIds = accessibleProjects.map((p) => p._id);

  const query = {
    $or: [
      { projectId: { $in: projectIds } },
      ...(req.user.role === 'Admin' ? [{ projectId: null }] : [])
    ]
  };

  if (req.query.projectId) {
    query.$or = [{ projectId: req.query.projectId }];
  }
  if (req.query.entityType) query.entityType = req.query.entityType;
  if (req.query.action) query.action = req.query.action;
  if (req.query.userId) query.userId = req.query.userId;

  const [logs, total] = await Promise.all([
    AuditLog.find(query)
      .populate('userId', 'name email role')
      .populate('projectId', 'name code')
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    AuditLog.countDocuments(query)
  ]);

  res.json({
    success: true,
    data: logs,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) }
  });
});
