const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notification.controller');
const { authenticate, authorize } = require('../../middlewares/auth.middleware');
const ROLES = require('../../constants/roles');

router.use(authenticate);

router.get('/', notificationController.getMyNotifications);
router.post('/classes/:classId', authorize(ROLES.TEACHER, ROLES.ADMIN), notificationController.notifyClass);
router.patch('/read-all', notificationController.markAllAsRead);
router.patch('/:id/read', notificationController.markAsRead);

module.exports = router;
