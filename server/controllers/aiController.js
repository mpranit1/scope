const { Project } = require('../models/Project');
const { ApiError, asyncHandler } = require('../utils/apiError');
const { userHasProjectAccess } = require('../middleware/projectAccess');
const { analyzeRequirementWithFallback } = require('../services/aiAnalysisService');

exports.analyzeRequirement = asyncHandler(async (req, res) => {
  const {
    projectId,
    title,
    description,
    category,
    acceptanceCriteria,
    estimatedEffort,
    changeType,
    excludeRequirementId
  } = req.body;

  if (!title && !description) {
    throw new ApiError(400, 'Please provide at least a requirement title or description to analyze.');
  }

  if (projectId) {
    const project = await Project.findById(projectId).lean();
    if (!project) throw new ApiError(404, 'Project not found.');
    if (!userHasProjectAccess(req.user, project)) {
      throw new ApiError(403, 'You do not have access to this project.');
    }
  }

  const result = await analyzeRequirementWithFallback({
    projectId: projectId || null,
    title: title || '',
    description: description || '',
    category: category || 'Functional',
    acceptanceCriteria: Array.isArray(acceptanceCriteria) ? acceptanceCriteria : [],
    estimatedEffort: Number(estimatedEffort || 0),
    changeType: changeType || null,
    excludeRequirementId: excludeRequirementId || null
  });

  res.json({ success: true, data: result });
});
