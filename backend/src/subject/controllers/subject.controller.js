const subjectService = require('../services/subject.service');
const { createSubjectSchema, updateSubjectSchema } = require('../validators/subject.validator');

class SubjectController {
    async getSubjects(req, res, next) {
        try {
            const { teacher_id, teacherId, search, status } = req.query;
            const subjects = await subjectService.getAllSubjects({
                teacherId: teacher_id || teacherId,
                search,
                status
            }, req.user);

            res.status(200).json({
                success: true,
                total: subjects.length,
                data: subjects
            });
        } catch (err) {
            next(err);
        }
    }

    async getSubjectById(req, res, next) {
        try {
            const { subjectId } = req.params;
            const subject = await subjectService.getSubjectById(subjectId);

            res.status(200).json({
                success: true,
                data: subject
            });
        } catch (err) {
            next(err);
        }
    }

    async createSubject(req, res, next) {
        try {
            const validated = createSubjectSchema.parse(req.body);
            const newSubject = await subjectService.createSubject(validated);

            res.status(201).json({
                success: true,
                message: 'Admin tạo môn học mới thành công',
                data: newSubject
            });
        } catch (err) {
            next(err);
        }
    }

    async updateSubject(req, res, next) {
        try {
            const { subjectId } = req.params;
            const validated = updateSubjectSchema.parse(req.body);
            const updated = await subjectService.updateSubject(subjectId, validated);

            res.status(200).json({
                success: true,
                message: 'Cập nhật môn học thành công',
                data: updated
            });
        } catch (err) {
            next(err);
        }
    }

    async deleteSubject(req, res, next) {
        try {
            const { subjectId } = req.params;
            const result = await subjectService.deleteOrDeactivateSubject(subjectId);

            res.status(200).json({
                success: true,
                message: result.message,
                data: result
            });
        } catch (err) {
            next(err);
        }
    }
}

module.exports = new SubjectController();
