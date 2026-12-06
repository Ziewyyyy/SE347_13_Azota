const { z } = require('zod');

const createAssignmentSchema = z.object({
    title: z.string().trim().min(3, 'Tiêu đề bài tập phải từ 3 ký tự trở lên'),
    description: z.string().trim().optional(),
    startTime: z.string().optional(),
    deadline: z.string().min(1, 'Vui lòng nhập hạn nộp bài tập'),
    maxScore: z.coerce.number().min(1, 'Điểm tối đa phải lớn hơn 0').optional().default(10),
    allowLate: z.preprocess((val) => val === 'true' || val === true, z.boolean()).optional().default(false)
});
const updateAssignmentSchema = z.object({
    title: z.string().trim().min(3, 'Tiêu đề bài tập phải từ 3 ký tự trở lên').optional(),
    description: z.string().trim().optional(),
    startTime: z.string().optional(),
    deadline: z.string().optional(),
    maxScore: z.coerce.number().min(1, 'Điểm tối đa phải lớn hơn 0').optional(),
    allowLate: z.preprocess((val) => val === 'true' || val === true, z.boolean()).optional()
});

const submitAssignmentSchema = z.object({
    content: z.string().trim().optional()
});

// Chấm bài tập
const gradeSubmissionSchema = z.object({
    score: z.coerce.number().min(0, 'Điểm không được âm'),
    feedback: z.string().trim().optional()
});

module.exports = {
    createAssignmentSchema,
    updateAssignmentSchema,
    submitAssignmentSchema,
    gradeSubmissionSchema
};
