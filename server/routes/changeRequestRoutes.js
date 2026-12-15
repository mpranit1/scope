const express = require('express');
const changeRequestController = require('../controllers/changeRequestController');
const { protect, authorize } = require('../middleware/auth');
const { upload } = require('../middleware/upload');

const router = express.Router();
router.use(protect);

router.get('/', changeRequestController.listChangeRequests);
router.post('/', upload.array('attachments', 5), changeRequestController.createChangeRequest);
router.get('/:id', changeRequestController.getChangeRequestById);
router.put('/:id', changeRequestController.updateChangeRequest);
router.post('/:id/analyze', changeRequestController.analyzeChangeRequest);
router.post('/:id/approve', authorize('Admin', 'Project Manager'), changeRequestController.approveChangeRequest);
router.post('/:id/reject', authorize('Admin', 'Project Manager'), changeRequestController.rejectChangeRequest);

module.exports = router;
