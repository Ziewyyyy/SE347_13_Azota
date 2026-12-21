const express = require('express');
const router = express.Router();
const examController = require('../controllers/exam.controller');
const { authenticate, authorize } = require('../../middlewares/auth.middleware');
const ROLES = require('../../constants/roles');

router.get('/:id/intro', authenticate, examController.getExamIntro);
router.post('/:id/attempts', authenticate, authorize(ROLES.STUDENT), examController.startAttempt);
router.get('/:id/my-result', authenticate, authorize(ROLES.STUDENT), examController.getMyResult);

router.get('/attempts/:attemptId', authenticate, examController.getAttemptDetail);
router.patch('/attempts/:attemptId/answers', authenticate, authorize(ROLES.STUDENT), examController.autoSaveAnswer);
router.post('/attempts/:attemptId/tab-switch', authenticate, authorize(ROLES.STUDENT), examController.logTabSwitch);
router.post('/attempts/:attemptId/submit', authenticate, authorize(ROLES.STUDENT), examController.submit);

router.post('/:id/questions', authenticate, authorize(ROLES.TEACHER, ROLES.ADMIN), examController.addQuestions);
router.patch('/:id/publish', authenticate, authorize(ROLES.TEACHER, ROLES.ADMIN), examController.publishExam);
router.get('/:id/attempts', authenticate, authorize(ROLES.TEACHER, ROLES.ADMIN), examController.getAttempts);
router.post('/attempts/:attemptId/grade-essay', authenticate, authorize(ROLES.TEACHER, ROLES.ADMIN), examController.gradeEssay);

router.put('/:id', authenticate, authorize(ROLES.TEACHER, ROLES.ADMIN), examController.updateExam);
router.delete('/:id', authenticate, authorize(ROLES.TEACHER, ROLES.ADMIN), examController.deleteExam);

module.exports = router;
