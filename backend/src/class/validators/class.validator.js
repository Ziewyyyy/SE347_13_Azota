const { z } = require('zod');

// Tao lop
const createClassSchema = z.object({
    classCode: z.string().trim().min(2, 'Mã lớp phải từ 2 ký tự trở lên'),
    className: z.string().trim().min(2, 'Tên lớp không được để trống'),
    subjectId: z.string().trim().min(1, 'Vui lòng chọn môn học'),
    teacherId: z.string().trim().min(1, 'Vui lòng chỉ định giảng viên phụ trách'),
    semester: z.string().trim().optional().default('HK1'),
    academicYear: z.number().int().optional().default(new Date().getFullYear())
});

const updateClassSchema = z.object({
    className: z.string().trim().min(2, 'Tên lớp không được để trống').optional(),
    teacherId: z.string().trim().optional(),
    semester: z.string().trim().optional(),
    academicYear: z.number().int().optional(),
    status: z.enum(['ACTIVE', 'CLOSED', 'ARCHIVED']).optional()
});

const joinClassSchema = z.object({
    inviteCode: z.string().trim().min(4, 'Mã tham gia lớp không hợp lệ')
});

const addStudentsSchema = z.object({
    studentIds: z.array(z.string().trim()).min(1, 'Danh sách sinh viên không được rỗng')
});

module.exports = {
    createClassSchema,
    updateClassSchema,
    joinClassSchema,
    addStudentsSchema
};
