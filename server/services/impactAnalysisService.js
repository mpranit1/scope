const { Task } = require('../models/Task');
const { Requirement } = require('../models/Requirement');
const { User } = require('../models/User');
const { SystemSetting } = require('../models/SystemSetting');

/**
 * Estimates time, cost, and resource impact for a ChangeRequest according to PRD Section 3.6.
 * - Additional effort = New estimated effort - Existing estimated effort
 * - Additional cost = Additional effort * Configured hourly development rate
 * - Revised budget = Current/Original budget + Additional cost
 * - Duration considers open workload, team size, parallelizability, and availability (not naive hours/8).
 */
const computeChangeRequestImpact = async ({ changeRequest, project, requirement = null }) => {
  const warnings = [];
  let dataSufficient = true;

  const settings = await SystemSetting.findOne({ key: 'global' }).lean();
  const hourlyRate = Number(project.hourlyRate || settings?.defaultHourlyRate || process.env.DEFAULT_HOURLY_RATE || 85);

  let existingEffort = 0;
  if (requirement) {
    existingEffort = Number(requirement.estimatedEffort || 0);
  } else if (changeRequest.originalEstimatedEffort) {
    existingEffort = Number(changeRequest.originalEstimatedEffort || 0);
  }

  let newEffort = Number(changeRequest.estimatedEffort || 0);
  if (changeRequest.changeType === 'Requirement Removal') {
    newEffort = 0;
  }

  const additionalEffort = Number((newEffort - existingEffort).toFixed(2));
  const needsEffortEstimate = !['Requirement Removal', 'Deadline Extension', 'Budget Expansion'].includes(
    changeRequest.changeType
  );

  if (needsEffortEstimate && newEffort === 0 && !changeRequest.estimatedByDevAt) {
    warnings.push(
      'Developer effort estimate has not been recorded yet. Time and cost impact figures are preliminary until a developer submits an effort estimate.'
    );
    dataSufficient = false;
  }

  let additionalCost = Number((additionalEffort * hourlyRate).toFixed(2));
  if (changeRequest.changeType === 'Budget Expansion' && Number(changeRequest.requestedBudgetIncrease || 0) > 0) {
    additionalCost = Number(changeRequest.requestedBudgetIncrease);
  }

  const baseBudget = Number(project.currentBudget ?? project.originalBudget ?? 0);
  const revisedBudget = Number(Math.max(0, baseBudget + additionalCost).toFixed(2));

  // Load team developers and open task workload
  const [teamUsers, openTasks, relatedTasks] = await Promise.all([
    User.find({ _id: { $in: project.teamMembers || [] }, isActive: true }).lean(),
    Task.find({ projectId: project._id, status: { $ne: 'Completed' } }).lean(),
    requirement ? Task.find({ projectId: project._id, requirementId: requirement._id }).lean() : []
  ]);

  const developers = teamUsers.filter((u) => u.role === 'Developer');
  const activeDeveloperCount = developers.length;

  if (activeDeveloperCount === 0) {
    warnings.push(
      'No active developers are currently assigned to this project. Duration estimate uses 1 baseline developer (32 effective hrs/week) and may underestimate delay.'
    );
    dataSufficient = false;
  }

  const effectiveDevCount = Math.max(1, activeDeveloperCount);
  const totalWeeklyCapacity = developers.length > 0
    ? developers.reduce((sum, d) => sum + Number(d.weeklyCapacityHours || 40) * 0.8, 0)
    : 32; // 80% effective focus factor per 40h week

  const existingOpenTaskHours = openTasks.reduce(
    (sum, t) => sum + Math.max(0, Number(t.estimatedEffort || 0) - Number(t.actualEffort || 0)),
    0
  );

  // Parallelizability decreases slightly when tasks have dependencies or large team coordination
  const dependentTasksCount = relatedTasks.length;
  const parallelizableFactor =
    dependentTasksCount > 2 ? 0.65 : effectiveDevCount > 1 ? 0.8 : 1.0;

  const effectiveDailyTeamHours = Math.max(
    4,
    (totalWeeklyCapacity / 5) * parallelizableFactor
  );

  let estimatedDelayDays = 0;
  if (additionalEffort > 0) {
    // Factor in existing queue congestion if open task load exceeds 2 weeks of team capacity
    const congestionMultiplier = existingOpenTaskHours > totalWeeklyCapacity * 2 ? 1.2 : 1.0;
    const workDays = Math.ceil((additionalEffort / effectiveDailyTeamHours) * congestionMultiplier);
    // Convert workdays to calendar days (approx 7/5)
    estimatedDelayDays = Math.ceil(workDays * 1.4);
  } else if (
    changeRequest.changeType === 'Deadline Extension' &&
    changeRequest.requestedCompletionDate &&
    project.deadline
  ) {
    const diff = Math.ceil(
      (new Date(changeRequest.requestedCompletionDate) - new Date(project.deadline)) /
        (1000 * 60 * 60 * 24)
    );
    estimatedDelayDays = Math.max(0, diff);
  }

  const currentDeadline = project.deadline ? new Date(project.deadline) : new Date();
  const revisedCompletionDate = new Date(currentDeadline.getTime() + estimatedDelayDays * 24 * 60 * 60 * 1000);

  // Recommend additional developers if delay > 10 days or open backlog + additional effort exceeds 3 weeks capacity
  const additionalDevelopersRecommended =
    estimatedDelayDays > 10 || existingOpenTaskHours + Math.max(0, additionalEffort) > totalWeeklyCapacity * 3
      ? Math.max(1, Math.ceil(Math.max(0, additionalEffort) / 80))
      : 0;

  // Impact level classification
  const budgetIncreasePct =
    project.originalBudget > 0 ? (additionalCost / project.originalBudget) * 100 : 0;

  let impactLevel = 'Low';
  const reasons = [];

  if (additionalEffort >= 60 || budgetIncreasePct >= 20 || estimatedDelayDays >= 14) {
    impactLevel = 'Critical';
  } else if (additionalEffort >= 30 || budgetIncreasePct >= 10 || estimatedDelayDays >= 7) {
    impactLevel = 'High';
  } else if (additionalEffort >= 12 || budgetIncreasePct >= 4 || estimatedDelayDays >= 3) {
    impactLevel = 'Medium';
  }

  if (additionalEffort > 0) {
    reasons.push(`adds ${additionalEffort} development hours`);
  } else if (additionalEffort < 0) {
    reasons.push(`reduces scope by ${Math.abs(additionalEffort)} hours`);
  }
  if (additionalCost !== 0) {
    reasons.push(`adjusts budget by $${additionalCost.toLocaleString()} (${budgetIncreasePct.toFixed(1)}% of original budget)`);
  }
  if (estimatedDelayDays > 0) {
    reasons.push(`projects ~${estimatedDelayDays} calendar day(s) of schedule impact across ${effectiveDevCount} developer(s)`);
  }
  if (dependentTasksCount > 0) {
    reasons.push(`impacts ${dependentTasksCount} linked task(s)`);
  }

  // Affected modules inference from linked requirement category + all project requirements
  const affectedModules = [];
  if (requirement?.category) affectedModules.push(requirement.category);
  if (changeRequest.proposedRequirementData?.category && !affectedModules.includes(changeRequest.proposedRequirementData.category)) {
    affectedModules.push(changeRequest.proposedRequirementData.category);
  }
  if (affectedModules.length === 0) {
    const reqs = await Requirement.find({ projectId: project._id }).select('category').lean();
    const cats = [...new Set(reqs.map((r) => r.category))];
    if (cats.length > 0) affectedModules.push(cats[0]);
  }

  const explanation =
    reasons.length > 0
      ? `Classified as ${impactLevel} impact because this change ${reasons.join(', ')}.`
      : `Classified as ${impactLevel} impact with minimal projected schedule or budget variance.`;

  return {
    additionalEffort,
    additionalCost,
    impactLevel,
    impactAnalysis: {
      time: {
        originalEffort: existingEffort,
        newEstimatedEffort: newEffort,
        additionalEffort,
        estimatedDelayDays,
        originalDeadline: project.deadline,
        revisedCompletionDate
      },
      cost: {
        originalBudget: baseBudget,
        hourlyRate,
        additionalEstimatedCost: additionalCost,
        revisedEstimatedBudget: revisedBudget
      },
      resources: {
        activeDeveloperCount,
        additionalDevelopersRecommended,
        existingOpenTaskHours: Number(existingOpenTaskHours.toFixed(1)),
        availableCapacityHoursPerWeek: Number(totalWeeklyCapacity.toFixed(1)),
        parallelizableFactor,
        affectedModules,
        dependentTasksCount
      },
      warnings,
      explanation,
      dataSufficient,
      analyzedAt: new Date()
    }
  };
};

module.exports = { computeChangeRequestImpact };
