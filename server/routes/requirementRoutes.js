const express = require('express');
const requirementController = require('../controllers/requirementController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

router.get('/', requirementController.listAllAccessibleRequirements);
router.get('/:id', requirementController.getRequirementById);
router.put('/:id', authorize('Admin', 'Project Manager'), requirementController.updateRequirement);
router.delete('/:id', authorize('Admin', 'Project Manager'), requirementController.deleteRequirement);
router.get('/:id/versions', requirementController.getRequirementVersions);

module.exports = router;
