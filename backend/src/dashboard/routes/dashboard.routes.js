const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboard.controller');
const { authenticate, authorize } = require('../../middlewares/auth.middleware');
const ROLES = require('../../constants/roles');

//giang vien va admin xem thong ke tong quan cac thang diem bai thi cua sinh vien
router.get('/exams/:examId/statistics', authenticate, authorize(ROLES.TEACHER, ROLES.ADMIN), dashboardController.getExamStatistics);

router.get('/deadlines', authenticate, authorize(ROLES.STUDENT), dashboardController.getUpcommingDeadlines);

router.get('/exams', authenticate, authorize(ROLES.STUDENT), dashboardController.getUpcomingExams);

router.get('/statistics', authenticate, authorize(ROLES.TEACHER), dashboardController.getTeacherStatistics);

module.exports = router;