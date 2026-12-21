const examService = require('../services/exam.service');
const {
    createExamSchema,
    updateExamSchema,
    addQuestionsSchema,
    autoSaveAnswerSchema,
    gradeEssaySchema
} = require('../validators/exam.validator');

class ExamController {
  
    async createExam(req, res, next) {
        try {
            const { classId } = req.params;
            const validated = createExamSchema.parse(req.body);
            const exam = await examService.createExam(classId, validated, req.user);

            res.status(201).json({
                success: true,
                message: 'Tạo bài thi mới thành công',
                data: exam
            });
        } catch (err) {
            next(err);
        }
    }

    async addQuestions(req, res, next) {
        try {
            const { id } = req.params;
            const validated = addQuestionsSchema.parse(req.body);
            const result = await examService.addQuestionsToExam(id, validated.questions, req.user);

            res.status(200).json({
                success: true,
                message: `Đã thêm ${result.length} câu hỏi vào đề thi thành công`,
                data: result
            });
        } catch (err) {
            next(err);
        }
    }

    async publishExam(req, res, next) {
        try {
            const { id } = req.params;
            const updated = await examService.publishExam(id, req.user);

            res.status(200).json({
                success: true,
                message: 'Xuất bản bài thi thành công',
                data: updated
            });
        } catch (err) {
            next(err);
        }
    }

    async getExamsByClass(req, res, next) {
        try {
            const { classId } = req.params;
            const exams = await examService.getExamsByClass(classId, req.user);

            res.status(200).json({
                success: true,
                data: exams
            });
        } catch (err) {
            next(err);
        }
    }
    async getExamIntro(req, res, next) {
        try {
            const { id } = req.params;
            const intro = await examService.getExamIntro(id, req.user);

            res.status(200).json({
                success: true,
                data: intro
            });
        } catch (err) {
            next(err);
        }
    }

    async startAttempt(req, res, next) {
        try {
            const { id } = req.params;
            const attemptData = await examService.startAttempt(id, req.user);

            res.status(200).json({
                success: true,
                message: 'Bắt đầu làm bài thi thành công',
                data: attemptData
            });
        } catch (err) {
            next(err);
        }
    }

    async autoSaveAnswer(req, res, next) {
        try {
            const { attemptId } = req.params;
            const validated = autoSaveAnswerSchema.parse(req.body);
            const saved = await examService.autoSaveAnswer(attemptId, validated, req.user);

            res.status(200).json({
                success: true,
                data: saved
            });
        } catch (err) {
            next(err);
        }
    }

    async logTabSwitch(req, res, next) {
        try {
            const { attemptId } = req.params;
            const result = await examService.logTabSwitch(attemptId, req.user);

            res.status(200).json({
                success: true,
                data: result
            });
        } catch (err) {
            next(err);
        }
    }

    async submit(req, res, next) {
        try {
            const { attemptId } = req.params;
            const isAutoSubmit = req.body.isAutoSubmit === true || req.body.isAutoSubmit === 'true';
            const result = await examService.submitExam(attemptId, { isAutoSubmit }, req.user);

            res.status(200).json({
                success: true,
                ...result
            });
        } catch (err) {
            next(err);
        }
    }

    async gradeEssay(req, res, next) {
        try {
            const { attemptId } = req.params;
            const validated = gradeEssaySchema.parse(req.body);
            const result = await examService.gradeEssay(attemptId, validated, req.user);

            res.status(200).json({
                success: true,
                ...result
            });
        } catch (err) {
            next(err);
        }
    }

    async getAttempts(req, res, next) {
        try {
            const { id } = req.params;
            const attempts = await examService.getAttempts(id, req.user);

            res.status(200).json({
                success: true,
                data: attempts
            });
        } catch (err) {
            next(err);
        }
    }

    async getAttemptDetail(req, res, next) {
        try {
            const { attemptId } = req.params;
            const detail = await examService.getAttemptDetail(attemptId, req.user);

            res.status(200).json({
                success: true,
                data: detail
            });
        } catch (err) {
            next(err);
        }
    }

    async getMyResult(req, res, next) {
        try {
            const { id } = req.params;
            const { attemptId } = req.query;
            const result = await examService.getMyExamResult(id, req.user, { attemptId });

            res.status(200).json({
                success: true,
                data: result
            });
        } catch (err) {
            next(err);
        }
    }

    async updateExam(req, res, next) {
        try {
            const { id } = req.params;
            const validated = updateExamSchema.parse(req.body);
            const updated = await examService.updateExam(id, validated, req.user);

            res.status(200).json({
                success: true,
                message: 'Cập nhật bài thi thành công',
                data: updated
            });
        } catch (err) {
            next(err);
        }
    }

    async deleteExam(req, res, next) {
        try {
            const { id } = req.params;
            const result = await examService.deleteExam(id, req.user);

            res.status(200).json({
                success: true,
                message: result.message
            });
        } catch (err) {
            next(err);
        }
    }
}

module.exports = new ExamController();
