const mongoose = require('mongoose');
const { Project } = require('../models/Project');
const { ApiError } = require('../utils/apiError');

/**
 * Checks whether a user is authorized to access a given project document.
 */
const userHasProjectAccess = (user, project) => {
  if (!user || !project) return false;
  if (user.role === 'Admin') return true;
  const uid = String(user._id);
  const managerId = String(project.managerId?._id || project.managerId || '');
  const clientId = String(project.clientId?._id || project.clientId || '');
  const memberIds = (project.teamMembers || []).map((m) => String(m._id || m));
  return uid === managerId || uid === clientId || memberIds.includes(uid);
};

/**
 * Returns MongoDB filter object restricting Project queries to the user's accessible projects.
 */
const getAccessibleProjectFilter = (user) => {
  if (!user) return { _id: null };
  if (user.role === 'Admin') return {};
  return {
    $or: [{ managerId: user._id }, { clientId: user._id }, { teamMembers: user._id }]
  };
};

/**
 * Middleware: loads project by :projectId or :id param and verifies user access.
 */
const requireProjectAccess = (paramName = 'id') => async (req, _res, next) => {
  try {
    const projectId = req.params[paramName] || req.body.projectId;
    if (!projectId || !mongoose.Types.ObjectId.isValid(projectId)) {
      return next(new ApiError(400, 'Valid project ID is required.'));
    }
    const project = await Project.findById(projectId);
    if (!project) {
      return next(new ApiError(404, 'Project not found.'));
    }
    if (!userHasProjectAccess(req.user, project)) {
      return next(new ApiError(403, 'You do not have access to this project.'));
    }
    req.project = project;
    return next();
  } catch (err) {
    return next(err);
  }
};

/**
 * Middleware: verifies user is Project Manager of this project or Admin.
 */
const requireProjectManagerOrAdmin = (req, _res, next) => {
  if (!req.project) {
    return next(new ApiError(500, 'Project context not loaded.'));
  }
  if (req.user.role === 'Admin') return next();
  const managerId = String(req.project.managerId?._id || req.project.managerId || '');
  if (req.user.role === 'Project Manager' && managerId === String(req.user._id)) {
    return next();
  }
  return next(new ApiError(403, 'Only the assigned Project Manager or an Admin can perform this action.'));
};

module.exports = {
  userHasProjectAccess,
  getAccessibleProjectFilter,
  requireProjectAccess,
  requireProjectManagerOrAdmin
};
