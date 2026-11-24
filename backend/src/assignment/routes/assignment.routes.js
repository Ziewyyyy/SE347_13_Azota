const express = require('express');
const router = express.Router();
const assignmentController = require('../controllers/assignment.controller');
const { authenticate, authorize } = require('../../middlewares/auth.middleware');
const { uploadAssignmentFile } = require('../../middlewares/upload.middleware');
const ROLES = require('../../constants/roles');

// 1. Xem chi tiết bài tập (Học sinh & Giảng viên)
router.get('/:id', authenticate, assignmentController.getAssignmentById);

// 2. Sinh viên nộp bài & xem bài nộp của mình
router.post('/:id/submit', authenticate, authorize(ROLES.STUDENT), uploadAssignmentFile, assignmentController.submit);
router.get('/:id/my-submission', authenticate, authorize(ROLES.STUDENT), assignmentController.getMySubmission);

// 3. Giảng viên xem danh sách bài nộp & chấm điểm
router.get('/:id/submissions', authenticate, authorize(ROLES.TEACHER, ROLES.ADMIN), assignmentController.getSubmissions);
router.post('/submissions/:submissionId/grade', authenticate, authorize(ROLES.TEACHER, ROLES.ADMIN), assignmentController.grade);

module.exports = router;
