const express = require('express');
const projectController = require('../controllers/projectController');
const requirementController = require('../controllers/requirementController');
const taskController = require('../controllers/taskController');
const analyticsController = require('../controllers/analyticsController');
const reportController = require('../controllers/reportController');
const { protect, authorize } = require('../middleware/auth');
const { requireProjectAccess, requireProjectManagerOrAdmin } = require('../middleware/projectAccess');

const router = express.Router();

router.use(protect);

router.get('/', projectController.listProjects);
router.post('/', authorize('Admin', 'Project Manager'), projectController.createProject);

router.get('/:id', projectController.getProjectById);
router.put('/:id', requireProjectAccess('id'), requireProjectManagerOrAdmin, projectController.updateProject);
router.delete('/:id', requireProjectAccess('id'), requireProjectManagerOrAdmin, projectController.deleteProject);

// Immutable Scope Baseline
router.post('/:id/baseline', requireProjectAccess('id'), requireProjectManagerOrAdmin, projectController.lockScopeBaseline);
router.get('/:id/baselines', requireProjectAccess('id'), projectController.getProjectBaselines);

// Project Requirements
router.get('/:id/requirements', requireProjectAccess('id'), requirementController.listProjectRequirements);
router.post(
  '/:id/requirements',
  requireProjectAccess('id'),
  requireProjectManagerOrAdmin,
  requirementController.createRequirement
);

// Project Tasks
router.get('/:id/tasks', requireProjectAccess('id'), taskController.listProjectTasks);
router.post(
  '/:id/tasks',
  requireProjectAccess('id'),
  requireProjectManagerOrAdmin,
  taskController.createTask
);

// Project Analytics, Impact, Discussions & Reports
router.get('/:id/impact-summary', requireProjectAccess('id'), projectController.getProjectImpactSummary);
router.get('/:id/analytics', requireProjectAccess('id'), analyticsController.getProjectAnalytics);
router.get('/:id/comments', requireProjectAccess('id'), projectController.getProjectComments);
router.post('/:id/comments', requireProjectAccess('id'), projectController.addProjectComment);

router.get('/:id/reports/summary', requireProjectAccess('id'), reportController.getSummaryReport);
router.get('/:id/reports/scope', requireProjectAccess('id'), reportController.getScopeReport);
router.get('/:id/reports/changes', requireProjectAccess('id'), reportController.getChangesReport);
router.get('/:id/reports/:reportType', requireProjectAccess('id'), reportController.getReportByType);

module.exports = router;
