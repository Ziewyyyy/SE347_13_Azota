const questionRepo = require('../repositories/question.repository');

class QuestionService {
    _validateQuestionOptions(type, options) {
        if (type === 'ESSAY') {
            if (Array.isArray(options) && options.length > 0) {
                const error = new Error('Câu hỏi tự luận không được có danh sách đáp án trắc nghiệm');
                error.statusCode = 400;
                throw error;
            }
            return;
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
        const subject = await questionRepo.findSubjectById(data.subjectId);
        if (!subject || subject.status !== 'ACTIVE') {
            const error = new Error('Môn học không tồn tại hoặc đã bị vô hiệu hóa');
            error.statusCode = 404;
            throw error;
        }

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
            if (!data.teacherId) {
                const error = new Error('Vui lòng chỉ định mã giảng viên cho câu hỏi');
                error.statusCode = 400;
                throw error;
            }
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
            options: data.type === 'ESSAY' ? [] : data.options
        });
    }

    async getQuestions(query, currentUser) {
        const { subjectId, type, difficulty, search, page = 1, limit = 20 } = query;
        const parsedPage = Math.max(1, parseInt(page, 10) || 1);
        const parsedLimit = Math.max(1, parseInt(limit, 10) || 20);
        const offset = (parsedPage - 1) * parsedLimit;

        let teacherId;
        if (currentUser.role === 'TEACHER') {
            const teacher = await questionRepo.findTeacherByUserId(currentUser.userId);
            if (teacher) {
                teacherId = teacher.teacherId;
            }
        }

        const filters = {
            subjectId,
            teacherId,
            type,
            difficulty,
            search
        };

        const [questions, total] = await Promise.all([
            questionRepo.findAll({
                ...filters,
                limit: parsedLimit,
                offset
            }),
            questionRepo.countAll(filters)
        ]);

        return {
            page: parsedPage,
            limit: parsedLimit,
            total,
            data: questions
        };
    }

    async getQuestionById(questionId, currentUser) {
        const question = await questionRepo.findById(questionId);
        if (!question || question.status !== 'ACTIVE') {
            const error = new Error('Câu hỏi không tồn tại hoặc đã bị vô hiệu hóa');
            error.statusCode = 404;
            throw error;
        }

        if (currentUser && currentUser.role === 'TEACHER') {
            const teacher = await questionRepo.findTeacherByUserId(currentUser.userId);
            if (!teacher || teacher.teacherId !== question.teacherId) {
                const error = new Error('Bạn không có quyền truy cập câu hỏi này');
                error.statusCode = 403;
                throw error;
            }
        }

        return question;
    }

    async updateQuestion(questionId, data, currentUser) {
        const question = await this.getQuestionById(questionId, currentUser);

        const isUsedInAttempts = await questionRepo.isUsedInExamAttempts(questionId);
        if (isUsedInAttempts && (data.type !== undefined || data.options !== undefined)) {
            const error = new Error('Câu hỏi đã có lượt làm bài thi, không thể thay đổi loại câu hỏi hoặc đáp án');
            error.statusCode = 409;
            throw error;
        }

        const type = data.type || question.type;
        const effectiveOptions = data.options !== undefined
            ? data.options
            : (type === 'ESSAY' ? [] : question.options);

        if (data.type !== undefined || data.options !== undefined) {
            this._validateQuestionOptions(type, effectiveOptions);
        }

        const optionsToSave = type === 'ESSAY' && data.type === 'ESSAY' ? [] : data.options;
        return await questionRepo.update(questionId, data, optionsToSave);
    }

    async deleteQuestion(questionId, currentUser) {
        await this.getQuestionById(questionId, currentUser);
        await questionRepo.softDelete(questionId);
        return { message: 'Đã vô hiệu hóa câu hỏi thành công' };
    }
}

module.exports = new QuestionService();
