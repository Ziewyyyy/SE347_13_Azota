const { z } = require('zod');

const createSubjectSchema = z.object({
    subjectCode: z.string().trim().min(2, 'Mã môn học phải từ 2 ký tự trở lên'),
    subjectName: z.string().trim().min(2, 'Tên môn học phải từ 2 ký tự trở lên'),
    credits: z.number().int().min(1, 'Số tín chỉ phải từ 1 trở lên').optional().default(3),
    description: z.string().optional()
});

const updateSubjectSchema = z.object({
    subjectName: z.string().trim().min(2, 'Tên môn học phải từ 2 ký tự trở lên').optional(),
    credits: z.number().int().min(1, 'Số tín chỉ phải từ 1 trở lên').optional(),
    description: z.string().optional(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional()
});

module.exports = {
    createSubjectSchema,
    updateSubjectSchema
};
