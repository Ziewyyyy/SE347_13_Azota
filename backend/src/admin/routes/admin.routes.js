const express = require('express');
const router = express.Router();
const adminController = require('../controllers/admin.controller');
const { authenticate, authorize } = require('../../middlewares/auth.middleware');
const ROLES = require('../../constants/roles');

router.use(authenticate, authorize(ROLES.ADMIN));
router.get('/dashboard', adminController.getDashboard);
router.get('/audit-logs', adminController.listAuditLogs);
router.get('/users', adminController.getAllUsers);
router.post('/users', adminController.createUser);
router.get('/users/:userId', adminController.getUser);
router.patch('/users/:userId', adminController.updateUser);
router.patch('/users/:userId/status', adminController.updateUserStatus);

module.exports = router;
