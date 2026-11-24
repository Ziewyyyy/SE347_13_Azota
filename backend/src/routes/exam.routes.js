const express = require('express');
const router = express.Router();
const examController = require('../controllers/exam.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const ROLES = require('../constants/roles');

// Sinh viên xem giới thiệu & Bắt đầu làm bài thi
router.get('/:id/intro', authenticate, examController.getExamIntro);
router.post('/:id/attempts', authenticate, authorize(ROLES.STUDENT), examController.startAttempt);

// Trong khi thi: Auto-save đáp án, Ghi nhận chuyển tab, Nộp bài
router.patch('/attempts/:attemptId/answers', authenticate, authorize(ROLES.STUDENT), examController.autoSaveAnswer);
router.post('/attempts/:attemptId/tab-switch', authenticate, authorize(ROLES.STUDENT), examController.logTabSwitch);
router.post('/attempts/:attemptId/submit', authenticate, authorize(ROLES.STUDENT), examController.submit);

// Giảng viên quản lý đề thi & chấm bài
router.post('/:id/questions', authenticate, authorize(ROLES.TEACHER, ROLES.ADMIN), examController.addQuestions);
router.patch('/:id/publish', authenticate, authorize(ROLES.TEACHER, ROLES.ADMIN), examController.publishExam);
router.get('/:id/attempts', authenticate, authorize(ROLES.TEACHER, ROLES.ADMIN), examController.getAttempts);
router.post('/attempts/:attemptId/grade-essay', authenticate, authorize(ROLES.TEACHER, ROLES.ADMIN), examController.gradeEssay);

module.exports = router;
