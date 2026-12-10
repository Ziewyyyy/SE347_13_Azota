const express = require('express');
const router = express.Router();
const adminController = require('../controllers/admin.controller');
const { authenticate, authorize } = require('../../middlewares/auth.middleware');
const ROLES = require('../../constants/roles');

router.get('/users', authenticate, authorize(ROLES.ADMIN), adminController.getAllUsers);
router.patch('/users/:userId/status', authenticate, authorize(ROLES.ADMIN), adminController.updateUserStatus);

module.exports = router;