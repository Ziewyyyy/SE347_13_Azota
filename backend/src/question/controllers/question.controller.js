const questionService = require('../services/question.service');
const { createQuestionSchema, updateQuestionSchema } = require('../validators/question.validator');

class QuestionController {
    // 1. Tạo câu hỏi
    async createQuestion(req, res, next) {
        try {
            const validated = createQuestionSchema.parse(req.body);
            const question = await questionService.createQuestion(validated, req.user);

            res.status(201).json({
                success: true,
                message: 'Tạo câu hỏi mới thành công',
                data: question
            });
        } catch (err) {
            next(err);
        }
    }

    // 2. Danh sách câu hỏi trong ngân hàng
    async getQuestions(req, res, next) {
        try {
            const result = await questionService.getQuestions(req.query, req.user);

            res.status(200).json({
                success: true,
                ...result
            });
        } catch (err) {
            next(err);
        }
    }

    // 3. Chi tiết câu hỏi
    async getQuestionById(req, res, next) {
        try {
            const { id } = req.params;
            const question = await questionService.getQuestionById(id);

            res.status(200).json({
                success: true,
                data: question
            });
        } catch (err) {
            next(err);
        }
    }

    // 4. Cập nhật câu hỏi
    async updateQuestion(req, res, next) {
        try {
            const { id } = req.params;
            const validated = updateQuestionSchema.parse(req.body);
            const updated = await questionService.updateQuestion(id, validated, req.user);

            res.status(200).json({
                success: true,
                message: 'Cập nhật câu hỏi thành công',
                data: updated
            });
        } catch (err) {
            next(err);
        }
    }

    // 5. Vô hiệu hóa câu hỏi
    async deleteQuestion(req, res, next) {
        try {
            const { id } = req.params;
            const result = await questionService.deleteQuestion(id, req.user);

            res.status(200).json({
                success: true,
                message: result.message
            });
        } catch (err) {
            next(err);
        }
    }
}

module.exports = new QuestionController();
