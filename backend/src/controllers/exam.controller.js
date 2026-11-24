const examService = require('../services/exam.service');
const {
    createExamSchema,
    addQuestionsSchema,
    autoSaveAnswerSchema,
    gradeEssaySchema
} = require('../validators/exam.validator');

class ExamController {
    // 1. Tạo bài thi (Giảng viên)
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

    // 2. Thêm câu hỏi vào bài thi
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

    // 3. Xuất bản bài thi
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

    // 4. Danh sách bài thi của lớp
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

    // 5. Sinh viên xem thông tin giới thiệu bài thi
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

    // 6. Bắt đầu làm bài thi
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

    // 7. Auto-save đáp án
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

    // 8. Ghi nhận sự kiện chuyển tab (Anti-cheat)
    async logTabSwitch(req, res, next) {
        try {
            const { attemptId } = req.params;
            const result = await examService.logTabSwitch(attemptId);

            res.status(200).json({
                success: true,
                data: result
            });
        } catch (err) {
            next(err);
        }
    }

    // 9. Nộp bài thi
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

    // 10. Giảng viên chấm tự luận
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

    // 11. Giảng viên xem danh sách các lượt thi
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
}

module.exports = new ExamController();
