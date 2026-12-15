const express = require('express');
const analyticsController = require('../controllers/analyticsController');
const aiController = require('../controllers/aiController');
const adminController = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

router.get('/dashboard/summary', analyticsController.getDashboardSummary);
router.get('/audit-logs', analyticsController.listAuditLogs);
router.post('/ai/analyze-requirement', aiController.analyzeRequirement);

router.get('/admin/settings', authorize('Admin'), adminController.getSystemSettings);
router.put('/admin/settings', authorize('Admin'), adminController.updateSystemSettings);

module.exports = router;
