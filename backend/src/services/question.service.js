const questionRepo = require('../repositories/question.respository');

class QuestionService {
    _validateQuestionOptions(type, options) {
        if (type === 'ESSAY') {
            return; // Câu tự luận không bắt buộc options
        }

        if (!options || !Array.isArray(options) || options.length < 2) {
            const error = new Error('Câu hỏi trắc nghiệm phải có ít nhất 2 đáp án lựa chọn');
            error.statusCode = 400;
            throw error;
        }

        const correctCount = options.filter(o => o.isCorrect === true).length;

        if (type === 'MULTIPLE_CHOICE' && correctCount !== 1) {
            const error = new Error('Câu hỏi trắc nghiệm một đáp án đúng (MULTIPLE_CHOICE) phải có chính xác 1 đáp án đúng');
            error.statusCode = 400;
            throw error;
        }

        if (type === 'TRUE_FALSE') {
            if (options.length !== 2) {
                const error = new Error('Câu hỏi Đúng/Sai (TRUE_FALSE) phải có đúng 2 lựa chọn (Đúng và Sai)');
                error.statusCode = 400;
                throw error;
            }
            if (correctCount !== 1) {
                const error = new Error('Câu hỏi Đúng/Sai phải có chính xác 1 đáp án đúng');
                error.statusCode = 400;
                throw error;
            }
        }

        if (type === 'MULTIPLE_ANSWER' && correctCount < 1) {
            const error = new Error('Câu hỏi nhiều đáp án đúng (MULTIPLE_ANSWER) phải có ít nhất 1 đáp án đúng');
            error.statusCode = 400;
            throw error;
        }
    }

    async createQuestion(data, currentUser) {
        let teacherId;
        if (currentUser.role === 'TEACHER') {
            const teacher = await questionRepo.findTeacherByUserId(currentUser.userId);
            if (!teacher) {
                const error = new Error('Không tìm thấy thông tin giảng viên');
                error.statusCode = 404;
                throw error;
            }
            teacherId = teacher.teacherId;
        } else {
            teacherId = data.teacherId;
        }

        this._validateQuestionOptions(data.type, data.options);

        return await questionRepo.createQuestionWithOptions({
            teacherId,
            subjectId: data.subjectId,
            type: data.type,
            content: data.content,
            difficulty: data.difficulty,
            defaultScore: data.defaultScore,
            options: data.options
        });
    }

    async getQuestions(query, currentUser) {
        const { subjectId, type, difficulty, search, page = 1, limit = 20 } = query;
        const offset = (Math.max(1, parseInt(page)) - 1) * parseInt(limit);

        let teacherId;
        if (currentUser.role === 'TEACHER') {
            const teacher = await questionRepo.findTeacherByUserId(currentUser.userId);
            if (teacher) {
                teacherId = teacher.teacherId;
            }
        }

        const questions = await questionRepo.findAll({
            subjectId,
            teacherId,
            type,
            difficulty,
            search,
            limit: parseInt(limit),
            offset
        });

        return {
            page: parseInt(page),
            limit: parseInt(limit),
            total: questions.length,
            data: questions
        };
    }

    async getQuestionById(questionId) {
        const question = await questionRepo.findById(questionId);
        if (!question || question.status !== 'ACTIVE') {
            const error = new Error('Câu hỏi không tồn tại hoặc đã bị vô hiệu hóa');
            error.statusCode = 404;
            throw error;
        }
        return question;
    }

    async updateQuestion(questionId, data, currentUser) {
        const question = await this.getQuestionById(questionId);

        if (currentUser.role === 'TEACHER') {
            const teacher = await questionRepo.findTeacherByUserId(currentUser.userId);
            if (!teacher || teacher.teacherId !== question.teacherId) {
                const error = new Error('Bạn không có quyền chỉnh sửa câu hỏi này');
                error.statusCode = 403;
                throw error;
            }
        }

        const type = data.type || question.type;
        if (data.options) {
            this._validateQuestionOptions(type, data.options);
        }

        return await questionRepo.update(questionId, data, data.options);
    }

    async deleteQuestion(questionId, currentUser) {
        const question = await this.getQuestionById(questionId);

        if (currentUser.role === 'TEACHER') {
            const teacher = await questionRepo.findTeacherByUserId(currentUser.userId);
            if (!teacher || teacher.teacherId !== question.teacherId) {
                const error = new Error('Bạn không có quyền xóa câu hỏi này');
                error.statusCode = 403;
                throw error;
            }
        }

        await questionRepo.softDelete(questionId);
        return { message: 'Đã vô hiệu hóa câu hỏi thành công' };
    }
}

module.exports = new QuestionService();
