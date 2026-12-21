const { z } = require('zod');

const optionSchema = z.object({
    content: z.string().trim().min(1, 'Nội dung đáp án không được để trống'),
    isCorrect: z.boolean().default(false),
    orderIndex: z.number().int().optional().default(0)
});

const createQuestionSchema = z.object({
    subjectId: z.string().uuid('Mã môn học không hợp lệ'),
    teacherId: z.string().uuid('Mã giảng viên không hợp lệ').optional(),
    type: z.enum(['MULTIPLE_CHOICE', 'MULTIPLE_ANSWER', 'TRUE_FALSE', 'ESSAY'], {
        errorMap: () => ({ message: 'Loại câu hỏi phải là MULTIPLE_CHOICE, MULTIPLE_ANSWER, TRUE_FALSE hoặc ESSAY' })
    }),
    content: z.string().trim().min(5, 'Nội dung câu hỏi phải từ 5 ký tự trở lên'),
    difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).optional().default('MEDIUM'),
    defaultScore: z.coerce.number().min(0.25).optional().default(1.00),
    options: z.array(optionSchema).optional().default([])
});

const updateQuestionSchema = z.object({
    content: z.string().trim().min(5, 'Nội dung câu hỏi phải từ 5 ký tự trở lên').optional(),
    difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).optional(),
    defaultScore: z.coerce.number().min(0.25).optional(),
    type: z.enum(['MULTIPLE_CHOICE', 'MULTIPLE_ANSWER', 'TRUE_FALSE', 'ESSAY']).optional(),
    options: z.array(optionSchema).optional()
});

module.exports = {
    createQuestionSchema,
    updateQuestionSchema
};
