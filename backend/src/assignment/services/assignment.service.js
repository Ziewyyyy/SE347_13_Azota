const assignmentRepo = require('../repositories/assignment.repository');
const classRepo = require('../../class/repositories/class.repository');
const db = require('../../config/database');
const { uploadDocumentToCloudinary } = require('../../config/cloudinary');
const { assertClassAccess } = require('../../utils/access.util');
const { httpError } = require('../../utils/http-error');

function requireActive(assignment) {
    if (assignment?.status !== 'ACTIVE') throw httpError(404, 'Bài tập không tồn tại hoặc đã bị vô hiệu hóa');
    return assignment;
}

function checkSchedule(startTime, deadline) {
    if (startTime && new Date(startTime) >= new Date(deadline)) {
        throw httpError(400, 'Hạn nộp phải sau thời điểm mở bài tập');
    }
}

function checkTeacher(assignment, teacherId) {
    if (teacherId !== null && assignment.classTeacherId !== teacherId) {
        throw httpError(403, 'Bạn không có quyền quản lý bài tập này');
    }
}

class AssignmentService {
    async createAssignment(classId, data, currentUser, fileBuffer, originalFilename) {
        return db.transaction(async client => {
            const classRoom = await classRepo.lockClass(classId, client);
            if (!classRoom) throw httpError(404, 'Lớp học không tồn tại');
            await assertClassAccess(classRoom, currentUser, true, client);
            if (classRoom.status !== 'ACTIVE') throw httpError(409, 'Lớp học không hoạt động');

            const startTime = data.startTime ?? new Date();
            checkSchedule(startTime, data.deadline);
            const fileUrl = fileBuffer
                ? await uploadDocumentToCloudinary(fileBuffer, originalFilename, 'azota/assignment_attachments')
                : null;
            return assignmentRepo.create({
                ...data,
                classId: classRoom.classId,
                teacherId: classRoom.teacherId,
                startTime,
                fileUrl,
                fileName: originalFilename
            }, client);
        });
    }

    async getClass(classId) {
        const classRoom = await classRepo.findById(classId);
        if (!classRoom) throw httpError(404, 'Lớp học không tồn tại');
        return classRoom;
    }

    async getStudent(userId) {
        const student = await assignmentRepo.findStudentByUserId(userId);
        if (!student) throw httpError(404, 'Hồ sơ sinh viên không tồn tại');
        return student;
    }

    async getManagingTeacherId(user) {
        if (user.role === 'ADMIN') return null;
        if (user.role === 'TEACHER') {
            const teacher = await assignmentRepo.findTeacherByUserId(user.userId);
            if (teacher) return teacher.teacherId;
        }
        throw httpError(403, 'Bạn không có quyền quản lý bài tập');
    }

    async getAssignmentsByClass(classId, currentUser) {
        const classRoom = await this.getClass(classId);
        await assertClassAccess(classRoom, currentUser);
        const student = currentUser.role === 'STUDENT' ? await this.getStudent(currentUser.userId) : null;
        return assignmentRepo.findByClassId(classRoom.classId, { studentId: student?.studentId });
    }

    async getAssignmentById(assignmentId, currentUser) {
        const assignment = requireActive(await assignmentRepo.findById(assignmentId));
        await assertClassAccess(await this.getClass(assignment.classId), currentUser);
        return assignment;
    }

    async updateAssignment(assignmentId, data, currentUser, fileBuffer, originalFilename) {
        const teacherId = await this.getManagingTeacherId(currentUser);
        return db.transaction(async client => {
            const assignment = requireActive(await assignmentRepo.lockAssignment(assignmentId, client, true));
            checkTeacher(assignment, teacherId);
            checkSchedule(data.startTime ?? assignment.startTime, data.deadline ?? assignment.deadline);
            if (data.maxScore !== undefined && await assignmentRepo.hasGradeAbove(assignmentId, data.maxScore, client)) {
                throw httpError(409, 'Điểm tối đa mới thấp hơn điểm đã chấm');
            }
            const fileUrl = fileBuffer
                ? await uploadDocumentToCloudinary(fileBuffer, originalFilename, 'azota/assignment_attachments')
                : null;
            return assignmentRepo.update(assignmentId, { ...data, fileUrl, fileName: originalFilename }, client);
        });
    }

    async deleteAssignment(assignmentId, currentUser) {
        const teacherId = await this.getManagingTeacherId(currentUser);
        await db.transaction(async client => {
            const assignment = requireActive(await assignmentRepo.lockAssignment(assignmentId, client, true));
            checkTeacher(assignment, teacherId);
            await assignmentRepo.softDelete(assignmentId, client);
        });
        return { message: 'Đã xóa bài tập thành công' };
    }

    async submitAssignment(assignmentId, { content }, fileBuffer, originalFilename, currentUser) {
        const student = await this.getStudent(currentUser.userId);
        if (!content && !fileBuffer?.length) throw httpError(400, 'Vui lòng nhập nội dung hoặc đính kèm file nộp bài');

        return db.transaction(async client => {
            const assignment = requireActive(await assignmentRepo.lockAssignment(assignmentId, client, false));
            const { rows: [member] } = await client.query(
                'SELECT "status" FROM class_members WHERE "classId" = $1 AND "studentId" = $2 FOR SHARE',
                [assignment.classId, student.studentId]
            );
            if (member?.status !== 'ACTIVE') throw httpError(403, 'Bạn không phải là thành viên hoạt động trong lớp này');

            const submittedAt = new Date();
            const late = submittedAt > new Date(assignment.deadline);
            if (assignment.startTime && submittedAt < new Date(assignment.startTime)) {
                throw httpError(403, 'Chưa đến thời gian nộp bài tập');
            }
            if (late && !assignment.allowLate) {
                throw httpError(403, 'Đã quá hạn nộp bài. Bài tập không cho phép nộp muộn');
            }
            const mayReplace = assignment.allowResubmission && !late;
            // Reserve the current submission before uploading. A concurrent duplicate with
            // resubmission disabled gets no row and cannot overwrite or upload a file.
            const status = late ? 'LATE' : 'SUBMITTED';
            const submission = await assignmentRepo.upsertSubmission({
                assignmentId, studentId: student.studentId, content, status, mayReplace, submittedAt
            }, client);
            if (!submission) throw httpError(403, 'Bài tập không cho phép nộp lại hoặc đã quá hạn nộp lại');

            if (fileBuffer?.length) {
                const fileUrl = await uploadDocumentToCloudinary(fileBuffer, originalFilename, 'azota/assignment_submissions');
                await assignmentRepo.addSubmissionFile(submission.submissionId, fileUrl, originalFilename, client);
            }
            const saved = await assignmentRepo.findSubmission(assignmentId, student.studentId, client);
            return {
                submission: saved,
                message: late ? 'Đã nộp bài tập (Ghi nhận nộp trễ)' : 'Nộp bài tập thành công'
            };
        });
    }

    async getMySubmission(assignmentId, currentUser) {
        await this.getAssignmentById(assignmentId, currentUser);
        const student = await this.getStudent(currentUser.userId);
        return (await assignmentRepo.findSubmission(assignmentId, student.studentId)) ?? null;
    }

    async getSubmissions(assignmentId, currentUser) {
        const assignment = requireActive(await assignmentRepo.findById(assignmentId));
        await assertClassAccess(await this.getClass(assignment.classId), currentUser, true);
        const submissions = await assignmentRepo.getSubmissionsByAssignmentId(assignmentId);
        return {
            assignmentId,
            assignmentTitle: assignment.title,
            maxScore: assignment.maxScore,
            totalSubmissions: submissions.length,
            submissions
        };
    }

    async gradeSubmission(submissionId, { score, feedback }, currentUser) {
        const teacherId = await this.getManagingTeacherId(currentUser);
        const assignmentId = await assignmentRepo.findSubmissionAssignmentId(submissionId);
        if (!assignmentId) throw httpError(404, 'Không tìm thấy bài nộp');
        return db.transaction(async client => {
            const assignment = requireActive(await assignmentRepo.lockAssignment(assignmentId, client, true));
            checkTeacher(assignment, teacherId);
            if (score > Number(assignment.maxScore)) {
                throw httpError(400, `Điểm số phải nằm trong khoảng từ 0 đến ${assignment.maxScore}`);
            }
            const updated = await assignmentRepo.gradeSubmission(submissionId, { score, feedback, gradedBy: teacherId }, client);
            return { submission: updated, message: 'Chấm điểm bài nộp thành công' };
        });
    }
}

module.exports = new AssignmentService();
