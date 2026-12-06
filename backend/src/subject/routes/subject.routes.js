const express = require('express');
const router = express.Router();
const subjectController = require('../controllers/subject.controller');
const { authenticate, authorize } = require('../../middlewares/auth.middleware');
const ROLES = require('../../constants/roles');

// 1. Xem danh sách môn học (Chỉ ADMIN và GIẢNG VIÊN được xem)
router.get('/', authenticate, authorize(ROLES.ADMIN, ROLES.TEACHER), subjectController.getSubjects);
router.get('/:subjectId', authenticate, authorize(ROLES.ADMIN, ROLES.TEACHER), subjectController.getSubjectById);

// 2. Quản lý môn học (CHỈ ADMIN)
router.post('/', authenticate, authorize(ROLES.ADMIN), subjectController.createSubject);
router.put('/:subjectId', authenticate, authorize(ROLES.ADMIN), subjectController.updateSubject);
router.delete('/:subjectId', authenticate, authorize(ROLES.ADMIN), subjectController.deleteSubject);

module.exports = router;
