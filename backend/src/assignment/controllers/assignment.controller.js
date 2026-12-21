const assignmentService = require('../services/assignment.service');
const {
    createAssignmentSchema,
    updateAssignmentSchema,
    submitAssignmentSchema,
    gradeSubmissionSchema
} = require('../validators/assignment.validator');

class AssignmentController {
    // 1. Tạo bài tập
    async createAssignment(req, res, next) {
        try {
            const { classId } = req.params;
            const validated = createAssignmentSchema.parse(req.body);
            const fileBuffer = req.file ? req.file.buffer : null;
            const originalFilename = req.file ? req.file.originalname : null;

            const assignment = await assignmentService.createAssignment(
                classId,
                validated,
                req.user,
                fileBuffer,
                originalFilename
            );

            res.status(201).json({
                success: true,
                message: 'Tạo bài tập mới thành công',
                data: assignment
            });
        } catch (err) {
            next(err);
        }
    }

    // 2. Danh sách bài tập trong lớp
    async getAssignmentsByClass(req, res, next) {
        try {
            const { classId } = req.params;
            const assignments = await assignmentService.getAssignmentsByClass(classId, req.user);

            res.status(200).json({
                success: true,
                data: assignments
            });
        } catch (err) {
            next(err);
        }
    }

    async getAssignmentById(req, res, next) {
        try {
            const { id } = req.params;
            const assignment = await assignmentService.getAssignmentById(id, req.user);

            res.status(200).json({
                success: true,
                data: assignment
            });
        } catch (err) {
            next(err);
        }
    }

    async submit(req, res, next) {
        try {
            const { id } = req.params;
            const validated = submitAssignmentSchema.parse(req.body);
            const fileBuffer = req.file ? req.file.buffer : null;
            const originalFilename = req.file ? req.file.originalname : null;

            const result = await assignmentService.submitAssignment(
                id,
                validated,
                fileBuffer,
                originalFilename,
                req.user
            );

            res.status(200).json({
                success: true,
                message: result.message,
                data: result.submission
            });
        } catch (err) {
            next(err);
        }
    }

    async getMySubmission(req, res, next) {
        try {
            const { id } = req.params;
            const submission = await assignmentService.getMySubmission(id, req.user);

            res.status(200).json({
                success: true,
                data: submission
            });
        } catch (err) {
            next(err);
        }
    }

    async getSubmissions(req, res, next) {
        try {
            const { id } = req.params;
            const result = await assignmentService.getSubmissions(id, req.user);

            res.status(200).json({
                success: true,
                data: result
            });
        } catch (err) {
            next(err);
        }
    }

    // 7. Giảng viên chấm điểm
    async grade(req, res, next) {
        try {
            const { submissionId } = req.params;
            const validated = gradeSubmissionSchema.parse(req.body);
            const result = await assignmentService.gradeSubmission(submissionId, validated, req.user);

            res.status(200).json({
                success: true,
                message: result.message,
                data: result.submission
            });
        } catch (err) {
            next(err);
        }
    }

    async updateAssignment(req, res, next) {
        try {
            const { id } = req.params;
            const validated = updateAssignmentSchema.parse(req.body);
            const fileBuffer = req.file ? req.file.buffer : null;
            const originalFilename = req.file ? req.file.originalname : null;
            
            const assignment = await assignmentService.updateAssignment(
                id,
                validated,
                req.user,
                fileBuffer,
                originalFilename
            );
            res.status(200).json({
                success: true,
                message: 'Cập nhật bài tập thành công',
                data: assignment
            });
        } catch (err) {
            next(err);
        }
    }
    async deleteAssignment(req, res, next) {
        try {
            const { id } = req.params;
            const result = await assignmentService.deleteAssignment(id, req.user);
            res.status(200).json({
                success: true,
                message: result.message
            });
        } catch (err) {
            next(err);
        }
    }
}

module.exports = new AssignmentController();
