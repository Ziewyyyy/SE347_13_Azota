const express = require('express');
const router = express.Router();
const classController = require('../controllers/class.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const ROLES = require('../constants/roles');

// 1. Xem danh sách lớp học (SV xem lớp mình học; GV xem lớp mình dạy; ADMIN xem tất cả)
router.get('/', authenticate, classController.getClasses);
router.post('/join', authenticate, authorize(ROLES.STUDENT), classController.joinClass);
router.get('/:classId', authenticate, classController.getClassById);
router.post('/', authenticate, authorize(ROLES.ADMIN, ROLES.TEACHER), classController.createClass);
router.put('/:classId', authenticate, authorize(ROLES.ADMIN, ROLES.TEACHER), classController.updateClass);
router.get('/:classId/students', authenticate, classController.getStudents);
router.post('/:classId/students', authenticate, authorize(ROLES.ADMIN, ROLES.TEACHER), classController.addStudents);

module.exports = router;
