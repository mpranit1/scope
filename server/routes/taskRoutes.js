const express = require('express');
const taskController = require('../controllers/taskController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(protect);

router.get('/', taskController.listAccessibleTasks);
router.put('/:id', taskController.updateTask);
router.delete('/:id', authorize('Admin', 'Project Manager'), taskController.deleteTask);

module.exports = router;
