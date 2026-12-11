const classService = require('../services/class.service');
const { createClassSchema, updateClassSchema, joinClassSchema, addStudentsSchema } = require('../validators/class.validator');

class ClassController {
    // Danh sach lop hoc
    async getClasses(req, res, next) {
        try {
            const { teacherId, teacher_id, subjectId, subject_id, search, status } = req.query;
            const result = await classService.getAllClasses({
                teacherId: teacherId || teacher_id,
                subjectId: subjectId || subject_id,
                search,
                status
            }, req.user);

            res.status(200).json({
                success: true,
                ...result
            });
        } catch (err) {
            next(err);
        }
    }

    // 2. Chi tiet lop
    async getClassById(req, res, next) {
        try {
            const { classId } = req.params;
            const classRoom = await classService.getClassById(classId, req.user);

            res.status(200).json({
                success: true,
                data: classRoom
            });
        } catch (err) {
            next(err);
        }
    }

    // Tao lop moi
    async createClass(req, res, next) {
        try {
            const validated = createClassSchema.parse(req.body);
            const newClass = await classService.createClass(validated, req.user);

            res.status(201).json({
                success: true,
                message: 'Tạo lớp học mới thành công',
                data: newClass
            });
        } catch (err) {
            next(err);
        }
    }
    async updateClass(req, res, next) {
        try {
            const { classId } = req.params;
            const validated = updateClassSchema.parse(req.body);
            const updated = await classService.updateClass(classId, validated, req.user);

            res.status(200).json({
                success: true,
                message: 'Cập nhật thông tin lớp học thành công',
                data: updated
            });
        } catch (err) {
            next(err);
        }
    }

    // Sinh vien tham gia lop hoc bang ma moi
    async joinClass(req, res, next) {
        try {
            const validated = joinClassSchema.parse(req.body);
            const result = await classService.joinClassByInviteCode(validated.inviteCode, req.user);

            res.status(200).json({
                success: true,
                ...result
            });
        } catch (err) {
            next(err);
        }
    }

    // 6. Danh sach sinh vien trong lop
    async getStudents(req, res, next) {
        try {
            const { classId } = req.params;
            const result = await classService.getStudentsInClass(classId, req.user);

            res.status(200).json({
                success: true,
                data: result
            });
        } catch (err) {
            next(err);
        }
    }

    // 7. Them sinh vien vao lop hoc (chi giao vien hoac admin moi co quyen)
    async addStudents(req, res, next) {
        try {
            const { classId } = req.params;
            const validated = addStudentsSchema.parse(req.body);
            const result = await classService.addStudentsToClass(classId, validated.studentIds, req.user);

            res.status(200).json({
                success: true,
                message: `Đã thêm ${result.added} sinh viên, bỏ qua ${result.skipped} sinh viên đã tồn tại`,
                data: result
            });
        } catch (err) {
            next(err);
        }
    }

    // 8. Sinh vien roi lop
    async leaveClass(req, res, next) {
        try {
            const { classId } = req.params;
            const result = await classService.leaveClass(classId, req.user);

            res.status(200).json({
                success: true,
                message: result.message
            });
        } catch (err) {
            next(err);
        }
    }

    // 9. Xoa sinh vien khoi lop (Giang vien / Admin)
    async removeStudent(req, res, next) {
        try {
            const { classId, studentId } = req.params;
            const result = await classService.removeStudentFromClass(classId, studentId, req.user);

            res.status(200).json({
                success: true,
                message: result.message
            });
        } catch (err) {
            next(err);
        }
    }
}

module.exports = new ClassController();
