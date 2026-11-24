const assignmentRepo = require('../repositories/assignment.respository');
const classRepo = require('../repositories/class.respository');
const { uploadDocumentToCloudinary } = require('../config/cloudinary');

class AssignmentService {
    // 1. Tạo bài tập mới
    async createAssignment(classId, data, currentUser, fileBuffer, originalFilename) {
        const classRoom = await classRepo.findById(classId);
        if (!classRoom) {
            const error = new Error('Lớp học không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        let teacherId;
        if (currentUser.role === 'TEACHER') {
            const teacher = await assignmentRepo.findTeacherByUserId(currentUser.userId);
            if (!teacher || teacher.teacherId !== classRoom.teacherId) {
                const error = new Error('Bạn không có quyền giao bài tập cho lớp học này');
                error.statusCode = 403;
                throw error;
            }
            teacherId = teacher.teacherId;
        } else {
            teacherId = classRoom.teacherId;
        }

        let fileUrl = data.fileUrl;
        if (fileBuffer) {
            fileUrl = await uploadDocumentToCloudinary(fileBuffer, originalFilename, 'azota/assignment_attachments');
        }

        return await assignmentRepo.create({
            classId: classRoom.classId,
            teacherId,
            title: data.title,
            description: data.description,
            fileUrl,
            startTime: data.startTime,
            deadline: data.deadline,
            maxScore: data.maxScore,
            allowLate: data.allowLate
        });
    }

    // 2. Danh sách bài tập theo lớp
    async getAssignmentsByClass(classId, currentUser) {
        const classRoom = await classRepo.findById(classId);
        if (!classRoom) {
            const error = new Error('Lớp học không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        if (currentUser.role === 'STUDENT') {
            const student = await assignmentRepo.findStudentByUserId(currentUser.userId);
            if (!student) {
                const error = new Error('Hồ sơ sinh viên không tồn tại');
                error.statusCode = 404;
                throw error;
            }
            return await assignmentRepo.findByClassId(classRoom.classId, { studentId: student.studentId });
        }

        return await assignmentRepo.findByClassId(classRoom.classId);
    }

    // 3. Chi tiết bài tập
    async getAssignmentById(assignmentId) {
        const assignment = await assignmentRepo.findById(assignmentId);
        if (!assignment || assignment.status === 'ARCHIVED') {
            const error = new Error('Bài tập không tồn tại hoặc đã bị lưu trữ');
            error.statusCode = 404;
            throw error;
        }
        return assignment;
    }

    // 4. Cập nhật bài tập
    async updateAssignment(assignmentId, data, currentUser, fileBuffer, originalFilename) {
        const assignment = await this.getAssignmentById(assignmentId);

        if (currentUser.role === 'TEACHER') {
            const teacher = await assignmentRepo.findTeacherByUserId(currentUser.userId);
            if (!teacher || teacher.teacherId !== assignment.teacherId) {
                const error = new Error('Bạn không có quyền chỉnh sửa bài tập này');
                error.statusCode = 403;
                throw error;
            }
        }

        let fileUrl = assignment.fileUrl;
        if (fileBuffer) {
            fileUrl = await uploadDocumentToCloudinary(fileBuffer, originalFilename, 'azota/assignment_attachments');
        }

        return await assignmentRepo.update(assignment.assignmentId, {
            ...data,
            fileUrl
        });
    }

    // 5. Xóa bài tập (Soft delete)
    async deleteAssignment(assignmentId, currentUser) {
        const assignment = await this.getAssignmentById(assignmentId);

        if (currentUser.role === 'TEACHER') {
            const teacher = await assignmentRepo.findTeacherByUserId(currentUser.userId);
            if (!teacher || teacher.teacherId !== assignment.teacherId) {
                const error = new Error('Bạn không có quyền xóa bài tập này');
                error.statusCode = 403;
                throw error;
            }
        }

        await assignmentRepo.softDelete(assignment.assignmentId);
        return { message: 'Đã xóa bài tập thành công' };
    }

    // 6. Sinh viên nộp bài tập (Có kiểm tra Deadline)
    async submitAssignment(assignmentId, { content }, fileBuffer, originalFilename, currentUser) {
        const student = await assignmentRepo.findStudentByUserId(currentUser.userId);
        if (!student) {
            const error = new Error('Hồ sơ sinh viên không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        const assignment = await this.getAssignmentById(assignmentId);

        // Kiểm tra thành viên lớp
        const member = await classRepo.findMember(assignment.classId, student.studentId);
        if (!member || member.status !== 'ACTIVE') {
            const error = new Error('Bạn không phải là thành viên hoạt động trong lớp này');
            error.statusCode = 403;
            throw error;
        }

        // Logic kiểm tra Deadline
        const now = new Date();
        const deadline = new Date(assignment.deadline);
        let status = 'SUBMITTED';

        if (now > deadline) {
            if (!assignment.allowLate) {
                const error = new Error('Đã quá thời hạn nộp bài. Bài tập này không cho phép nộp muộn.');
                error.statusCode = 403;
                throw error;
            }
            status = 'LATE';
        }

        let fileUrl = null;
        if (fileBuffer) {
            fileUrl = await uploadDocumentToCloudinary(fileBuffer, originalFilename, 'azota/assignment_submissions');
        }

        if (!content && !fileUrl) {
            const error = new Error('Vui lòng nhập nội dung hoặc đính kèm file nộp bài');
            error.statusCode = 400;
            throw error;
        }

        const submission = await assignmentRepo.upsertSubmission({
            assignmentId: assignment.assignmentId,
            studentId: student.studentId,
            content,
            fileUrl,
            status
        });

        return {
            submission,
            message: status === 'LATE' ? 'Đã nộp bài tập (Ghi nhận nộp trễ)' : 'Nộp bài tập thành công'
        };
    }

    // 7. Sinh viên xem bài nộp của chính mình
    async getMySubmission(assignmentId, currentUser) {
        const student = await assignmentRepo.findStudentByUserId(currentUser.userId);
        if (!student) {
            const error = new Error('Hồ sơ sinh viên không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        const submission = await assignmentRepo.findSubmission(assignmentId, student.studentId);
        return submission || null;
    }

    // 8. Giảng viên xem danh sách bài nộp của cả lớp
    async getSubmissions(assignmentId, currentUser) {
        const assignment = await this.getAssignmentById(assignmentId);

        if (currentUser.role === 'TEACHER') {
            const teacher = await assignmentRepo.findTeacherByUserId(currentUser.userId);
            if (!teacher || teacher.teacherId !== assignment.teacherId) {
                const error = new Error('Bạn không có quyền xem bài nộp của bài tập này');
                error.statusCode = 403;
                throw error;
            }
        }

        const submissions = await assignmentRepo.getSubmissionsByAssignmentId(assignment.assignmentId);
        return {
            assignmentId: assignment.assignmentId,
            assignmentTitle: assignment.title,
            maxScore: assignment.maxScore,
            totalSubmissions: submissions.length,
            submissions
        };
    }

    // 9. Giảng viên chấm điểm & nhận xét
    async gradeSubmission(submissionId, { score, feedback }, currentUser) {
        const submission = await assignmentRepo.findSubmissionById(submissionId);
        if (!submission) {
            const error = new Error('Không tìm thấy bài nộp');
            error.statusCode = 404;
            throw error;
        }

        if (currentUser.role === 'TEACHER') {
            const teacher = await assignmentRepo.findTeacherByUserId(currentUser.userId);
            if (!teacher || teacher.teacherId !== submission.teacherId) {
                const error = new Error('Bạn không có quyền chấm bài nộp này');
                error.statusCode = 403;
                throw error;
            }
        }

        const numericScore = parseFloat(score);
        if (isNaN(numericScore) || numericScore < 0 || numericScore > parseFloat(submission.maxScore)) {
            const error = new Error(`Điểm số không hợp lệ. Phải nằm trong khoảng từ 0 đến ${submission.maxScore}`);
            error.statusCode = 400;
            throw error;
        }

        const updated = await assignmentRepo.gradeSubmission(submissionId, {
            score: numericScore,
            feedback
        });

        return {
            submission: updated,
            message: 'Chấm điểm bài nộp thành công'
        };
    }
}

module.exports = new AssignmentService();
