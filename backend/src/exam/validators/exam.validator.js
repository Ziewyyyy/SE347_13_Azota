const { z } = require('zod');

const createExamSchema = z.object({
    title: z.string().trim().min(3, 'Tiêu đề bài thi phải từ 3 ký tự trở lên'),
    description: z.string().trim().optional(),
    startTime: z.string().min(1, 'Vui lòng nhập thời gian bắt đầu bài thi'),
    endTime: z.string().min(1, 'Vui lòng nhập thời gian kết thúc bài thi'),
    durationMinutes: z.coerce.number().int().min(1, 'Thời lượng làm bài phải từ 1 phút trở lên'),
    maxAttempts: z.coerce.number().int().min(1).optional().default(1),
    totalScore: z.coerce.number().min(1).optional().default(10.00),
    shuffleQuestions: z.preprocess((val) => val === 'true' || val === true, z.boolean()).optional().default(false),
    shuffleAnswers: z.preprocess((val) => val === 'true' || val === true, z.boolean()).optional().default(false),
    resultMode: z.enum(['VIEW_IMMEDIATELY', 'VIEW_AFTER_CLOSE', 'NO_VIEW']).optional().default('VIEW_AFTER_CLOSE')
});

const updateExamSchema = z.object({
    title: z.string().trim().min(3, 'Tiêu đề bài thi phải từ 3 ký tự trở lên').optional(),
    description: z.string().trim().optional(),
    startTime: z.string().optional(),
    endTime: z.string().optional(),
    durationMinutes: z.coerce.number().int().min(1, 'Thời lượng làm bài phải từ 1 phút trở lên').optional(),
    maxAttempts: z.coerce.number().int().min(1).optional(),
    totalScore: z.coerce.number().min(1).optional(),
    shuffleQuestions: z.preprocess((val) => val === 'true' || val === true, z.boolean()).optional(),
    shuffleAnswers: z.preprocess((val) => val === 'true' || val === true, z.boolean()).optional(),
    resultMode: z.enum(['VIEW_IMMEDIATELY', 'VIEW_AFTER_CLOSE', 'NO_VIEW']).optional()
});

const addQuestionsSchema = z.object({
    questions: z.array(z.object({
        questionId: z.string().uuid('Mã câu hỏi không hợp lệ'),
        score: z.coerce.number().min(0.1).optional().default(1.00),
        orderIndex: z.number().int().optional()
    })).min(1, 'Danh sách câu hỏi không được rỗng')
});

const autoSaveAnswerSchema = z.object({
    questionId: z.string().uuid('Mã câu hỏi không hợp lệ'),
    selectedOptions: z.array(z.string().uuid()).optional().default([]),
    essayAnswer: z.string().optional()
});

const gradeEssaySchema = z.object({
    questionId: z.string().uuid('Mã câu hỏi không hợp lệ'),
    score: z.coerce.number().min(0, 'Điểm không được âm')
});

module.exports = {
    createExamSchema,
    updateExamSchema,
    addQuestionsSchema,
    autoSaveAnswerSchema,
    gradeEssaySchema
};
