const assignmentRepo = require('../repositories/assignment.repository');
const classRepo = require('../../class/repositories/class.repository');
const { uploadDocumentToCloudinary } = require('../../config/cloudinary');
const { assertClassAccess } = require('../../utils/access.util');

class AssignmentService {
    // tao bai moi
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

    async getAssignmentsByClass(classId, currentUser) {
        const classRoom = await classRepo.findById(classId);
        if (!classRoom) {
            const error = new Error('Lớp học không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        await assertClassAccess(classRoom, currentUser);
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

    async getAssignmentById(assignmentId, currentUser) {
        const assignment = await assignmentRepo.findById(assignmentId);
        if (!assignment || assignment.status !== 'ACTIVE') {
            const error = new Error('Bài tập không tồn tại hoặc đã bị vô hiệu hóa');
            error.statusCode = 404;
            throw error;
        }
        if (currentUser) {
            const classRoom = await classRepo.findById(assignment.classId);
            await assertClassAccess(classRoom, currentUser);
        }
        return assignment;
    }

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

    // Soft delete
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

    async submitAssignment(assignmentId, { content }, fileBuffer, originalFilename, currentUser) {
        const student = await assignmentRepo.findStudentByUserId(currentUser.userId);
        if (!student) {
            const error = new Error('Hồ sơ sinh viên không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        const assignment = await this.getAssignmentById(assignmentId);
        const member = await classRepo.findMember(assignment.classId, student.studentId);
        if (!member || member.status !== 'ACTIVE') {
            const error = new Error('Bạn không phải là thành viên hoạt động trong lớp này');
            error.statusCode = 403;
            throw error;
        }
        const now = new Date();
        const deadline = new Date(assignment.deadline);
        if (assignment.startTime && now < new Date(assignment.startTime)) {
            const error = new Error('Chưa đến thời gian nộp bài tập');
            error.statusCode = 403;
            throw error;
        }
        const existingSubmission = await assignmentRepo.findSubmission(assignment.assignmentId, student.studentId);
        if (existingSubmission && (!assignment.allowResubmission || now > deadline)) {
            const error = new Error('Bài tập không cho phép nộp lại hoặc đã quá hạn nộp lại');
            error.statusCode = 403;
            throw error;
        }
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

    async getMySubmission(assignmentId, currentUser) {
        await this.getAssignmentById(assignmentId, currentUser);
        const student = await assignmentRepo.findStudentByUserId(currentUser.userId);
        if (!student) {
            const error = new Error('Hồ sơ sinh viên không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        const submission = await assignmentRepo.findSubmission(assignmentId, student.studentId);
        return submission || null;
    }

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

    //giang vien cham diem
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
