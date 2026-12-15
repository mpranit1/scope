const express = require('express');
const authController = require('../controllers/authController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.get('/', protect, authController.listUsers);
router.put('/:id', protect, authorize('Admin'), authController.adminUpdateUser);

module.exports = router;
