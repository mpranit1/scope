const { Project } = require('../models/Project');
const { Requirement } = require('../models/Requirement');
const { ScopeBaseline } = require('../models/ScopeBaseline');
const { ChangeRequest } = require('../models/ChangeRequest');
const { notifyUsers } = require('./notificationService');

/**
 * Computes authoritative scope metrics for a project following PRD Section 4 rules:
 * - Pending and rejected change requests NEVER increase approved scope.
 * - Only approved/modified requirements contribute to current approved scope.
 * - Approved requirement removals reduce current approved scope.
 * - Baseline effort of 0 avoids division by zero.
 */
const calculateProjectScopeMetrics = async (projectId) => {
  const [project, baseline, requirements, changeRequests] = await Promise.all([
    Project.findById(projectId).lean(),
    ScopeBaseline.findOne({ projectId }).sort({ baselineVersion: 1 }).lean(),
    Requirement.find({ projectId }).lean(),
    ChangeRequest.find({ projectId }).lean()
  ]);

  if (!project) return null;

  const baselineEffort = baseline ? Number(baseline.totalEstimatedEffort || 0) : 0;
  const baselineBudget = baseline ? Number(baseline.baselineBudget || 0) : Number(project.originalBudget || 0);
  const baselineCount = baseline ? baseline.approvedRequirementsSnapshot.length : 0;

  const approvedReqs = requirements.filter((r) => r.status === 'Approved' || r.status === 'Modified');
  const removedReqs = requirements.filter((r) => r.status === 'Removed');
  const draftOrPendingReqs = requirements.filter(
    (r) => r.status === 'Draft' || r.status === 'Pending Approval'
  );

  const currentApprovedEffort = approvedReqs.reduce((sum, r) => sum + Number(r.estimatedEffort || 0), 0);

  let scopeGrowthPercentage = null;
  let scopeGrowthDisplay = 'N/A (No baseline locked)';
  if (baseline && baselineEffort > 0) {
    scopeGrowthPercentage = Number(
      (((currentApprovedEffort - baselineEffort) / baselineEffort) * 100).toFixed(2)
    );
    scopeGrowthDisplay = `${scopeGrowthPercentage > 0 ? '+' : ''}${scopeGrowthPercentage}%`;
  } else if (baseline && baselineEffort === 0) {
    scopeGrowthDisplay = 'N/A (Baseline effort is 0 hrs)';
  }

  const pendingStatuses = new Set(['Submitted', 'Under Review', 'Impact Analysis']);
  const approvedStatuses = new Set(['Approved', 'Implemented']);

  const pendingCRs = changeRequests.filter((c) => pendingStatuses.has(c.status));
  const approvedCRs = changeRequests.filter((c) => approvedStatuses.has(c.status));
  const rejectedCRs = changeRequests.filter((c) => c.status === 'Rejected');

  const pendingAdditionalEffort = pendingCRs.reduce((sum, c) => sum + Number(c.additionalEffort || 0), 0);
  const approvedAdditionalEffort = approvedCRs.reduce((sum, c) => sum + Number(c.additionalEffort || 0), 0);
  const approvedAdditionalCost = approvedCRs.reduce((sum, c) => sum + Number(c.estimatedCost || 0), 0);

  const changeTypeBreakdown = {};
  for (const cr of changeRequests) {
    changeTypeBreakdown[cr.changeType] = (changeTypeBreakdown[cr.changeType] || 0) + 1;
  }

  const threshold = Number(project.highCreepThresholdPct ?? 25);
  const isHighScopeCreep = scopeGrowthPercentage !== null && scopeGrowthPercentage >= threshold;

  const deadlineDeviationDays =
    project.originalDeadline && project.deadline
      ? Math.round((new Date(project.deadline) - new Date(project.originalDeadline)) / (1000 * 60 * 60 * 24))
      : 0;

  return {
    projectId: String(project._id),
    projectName: project.name,
    hasBaseline: Boolean(baseline),
    baselineVersion: baseline ? baseline.baselineVersion : null,
    baselineLockedAt: baseline ? baseline.approvedAt : null,
    baselineEffort,
    baselineBudget,
    baselineRequirementCount: baselineCount,
    currentApprovedEffort,
    currentApprovedRequirementCount: approvedReqs.length,
    removedRequirementCount: removedReqs.length,
    draftOrPendingRequirementCount: draftOrPendingReqs.length,
    effortDeltaFromBaseline: baseline ? Number((currentApprovedEffort - baselineEffort).toFixed(2)) : 0,
    scopeGrowthPercentage,
    scopeGrowthDisplay,
    highCreepThresholdPct: threshold,
    isHighScopeCreep,
    originalBudget: Number(project.originalBudget || 0),
    currentBudget: Number(project.currentBudget ?? project.originalBudget ?? 0),
    approvedAdditionalCost,
    approvedAdditionalEffort,
    pendingAdditionalEffort,
    deadlineDeviationDays,
    changeRequestsSummary: {
      total: changeRequests.length,
      pending: pendingCRs.length,
      approved: approvedCRs.length,
      rejected: rejectedCRs.length
    },
    changeTypeBreakdown
  };
};

/**
 * Checks whether project crossed the high scope-creep threshold and notifies the PM.
 */
const checkAndNotifyHighScopeCreep = async (projectId) => {
  const metrics = await calculateProjectScopeMetrics(projectId);
  if (!metrics || !metrics.isHighScopeCreep) return metrics;

  const project = await Project.findById(projectId).lean();
  if (!project) return metrics;

  await notifyUsers({
    userIds: [project.managerId],
    projectId,
    relatedEntityType: 'Project',
    relatedEntityId: projectId,
    message: `High scope creep alert on "${project.name}": approved scope grew by ${metrics.scopeGrowthPercentage}% (threshold: ${metrics.highCreepThresholdPct}%).`,
    type: 'HIGH_SCOPE_CREEP'
  });

  return metrics;
};

module.exports = {
  calculateProjectScopeMetrics,
  checkAndNotifyHighScopeCreep
};
