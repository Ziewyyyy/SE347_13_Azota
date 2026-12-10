const express = require('express');
const router = express.Router();
const questionController = require('../controllers/question.controller');
const { authenticate, authorize } = require('../../middlewares/auth.middleware');
const ROLES = require('../../constants/roles');

// Quản lý Ngân hàng câu hỏi (Chỉ dành cho Giảng viên và Admin)
router.use(authenticate, authorize(ROLES.TEACHER, ROLES.ADMIN));

router.get('/', questionController.getQuestions);
router.post('/', questionController.createQuestion);
router.get('/:id', questionController.getQuestionById);
router.put('/:id', questionController.updateQuestion);
router.delete('/:id', questionController.deleteQuestion);

module.exports = router;
