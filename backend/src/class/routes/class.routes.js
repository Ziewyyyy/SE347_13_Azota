const express = require('express');
const router = express.Router();
const classController = require('../controllers/class.controller');
const assignmentController = require('../../assignment/controllers/assignment.controller');
const examController = require('../../exam/controllers/exam.controller');
const { authenticate, authorize } = require('../../middlewares/auth.middleware');
const { uploadAssignmentFile } = require('../../middlewares/upload.middleware');
const ROLES = require('../../constants/roles');

// 1. Xem danh sách lớp học (SV xem lớp mình học; GV xem lớp mình dạy; ADMIN xem tất cả)
router.get('/', authenticate, classController.getClasses);
router.post('/join', authenticate, authorize(ROLES.STUDENT), classController.joinClass);
router.get('/:classId', authenticate, classController.getClassById);
router.post('/', authenticate, authorize(ROLES.ADMIN, ROLES.TEACHER), classController.createClass);
router.put('/:classId', authenticate, authorize(ROLES.ADMIN, ROLES.TEACHER), classController.updateClass);
router.get('/:classId/students', authenticate, classController.getStudents);
router.post('/:classId/students', authenticate, authorize(ROLES.ADMIN, ROLES.TEACHER), classController.addStudents);
router.delete('/:classId/students/:studentId', authenticate, authorize(ROLES.ADMIN, ROLES.TEACHER), classController.removeStudent);
router.post('/:classId/leave', authenticate, authorize(ROLES.STUDENT), classController.leaveClass);

// Bài tập trong lớp
router.get('/:classId/assignments', authenticate, assignmentController.getAssignmentsByClass);
router.post('/:classId/assignments', authenticate, authorize(ROLES.ADMIN, ROLES.TEACHER), uploadAssignmentFile, assignmentController.createAssignment);

// Bài thi trong lớp
router.get('/:classId/exams', authenticate, examController.getExamsByClass);
router.post('/:classId/exams', authenticate, authorize(ROLES.ADMIN, ROLES.TEACHER), examController.createExam);

module.exports = router;
