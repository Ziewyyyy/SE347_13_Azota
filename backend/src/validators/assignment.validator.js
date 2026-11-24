const { z } = require('zod');

// 1. Kiểm tra khi tạo bài tập
const createAssignmentSchema = z.object({
    title: z.string().trim().min(3, 'Tiêu đề bài tập phải từ 3 ký tự trở lên'),
    description: z.string().trim().optional(),
    startTime: z.string().optional(),
    deadline: z.string().min(1, 'Vui lòng nhập hạn nộp bài tập'),
    maxScore: z.coerce.number().min(1, 'Điểm tối đa phải lớn hơn 0').optional().default(10),
    allowLate: z.preprocess((val) => val === 'true' || val === true, z.boolean()).optional().default(false)
});

// 2. Kiểm tra khi nộp bài
const submitAssignmentSchema = z.object({
    content: z.string().trim().optional()
});

// 3. Kiểm tra khi chấm điểm
const gradeSubmissionSchema = z.object({
    score: z.coerce.number().min(0, 'Điểm không được âm'),
    feedback: z.string().trim().optional()
});

module.exports = {
    createAssignmentSchema,
    submitAssignmentSchema,
    gradeSubmissionSchema
};
