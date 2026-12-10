const crypto = require('crypto');
const classRepo = require('../repositories/class.repository');
const subjectRepo = require('../../subject/repositories/subject.repository');
const db = require('../../config/database');

class ClassService {
    // 1. Lấy danh sách lớp
    async getAllClasses(query, currentUser) {
        // Nếu là Sinh viên: chỉ lấy các lớp mà sinh viên đó là thành viên
        if (currentUser.role === 'STUDENT') {
            const student = await classRepo.findStudentByUserId(currentUser.userId);
            if (!student) {
                return { totalClass: 0, totalStudent: 0, data: [] };
            }
            query.studentId = student.studentId;
        }

        const classes = await classRepo.findAll(query);
        const totalStudent = classes.reduce((sum, c) => sum + (c.studentCount || 0), 0);

        return {
            totalClass: classes.length,
            totalStudent,
            data: classes
        };
    }
    async getClassById(classId) {
        const classRoom = await classRepo.findById(classId);
        if (!classRoom) {
            const error = new Error('Lớp học không tồn tại');
            error.statusCode = 404;
            throw error;
        }
        return classRoom;
    }
    async createClass({ classCode, className, subjectId, teacherId, semester, academicYear }) {
        const subject = await subjectRepo.findById(subjectId);
        if (!subject) {
            const error = new Error('Môn học không tồn tại');
            error.statusCode = 404;
            throw error;
        }
        const existingClass = await classRepo.findByCode(classCode);
        if (existingClass) {
            const error = new Error(`Mã lớp '${classCode}' đã tồn tại`);
            error.statusCode = 409;
            throw error;
        }
        let inviteCode;
        let isCodeUnique = false;
        while (!isCodeUnique) {
            inviteCode = 'AZ' + crypto.randomBytes(2).toString('hex').toUpperCase();
            const existingCode = await classRepo.findByInviteCode(inviteCode);
            if (!existingCode) {
                isCodeUnique = true;
            }
        }

        return await classRepo.create({
            classCode,
            className,
            subjectId: subject.subjectId,
            teacherId,
            semester,
            academicYear,
            inviteCode
        });
    }
    async updateClass(classId, updateData) {
        const classRoom = await this.getClassById(classId);
        return await classRepo.update(classRoom.classId, updateData);
    }
    async joinClassByInviteCode(inviteCode, currentUser) {
        const student = await classRepo.findStudentByUserId(currentUser.userId);
        if (!student) {
            const error = new Error('Không tìm thấy thông tin hồ sơ sinh viên');
            error.statusCode = 404;
            throw error;
        }
        const classRoom = await classRepo.findByInviteCode(inviteCode);
        if (!classRoom) {
            const error = new Error('Mã tham gia lớp không hợp lệ hoặc không tồn tại');
            error.statusCode = 404;
            throw error;
        }
        if (classRoom.status !== 'ACTIVE') {
            const error = new Error('Lớp học đã đóng hoặc được lưu trữ, không thể tham gia');
            error.statusCode = 409;
            throw error;
        }
        const existingMember = await classRepo.findMember(classRoom.classId, student.studentId);
        if (existingMember && existingMember.status === 'ACTIVE') {
            const error = new Error('Bạn đã là thành viên của lớp học này rồi');
            error.statusCode = 409;
            throw error;
        }
        await classRepo.addStudentToClass(classRoom.classId, student.studentId);
        return {
            classId: classRoom.classId,
            classCode: classRoom.classCode,
            className: classRoom.className,
            message: 'Tham gia lớp học thành công'
        };
    }
    async getStudentsInClass(classId) {
        const classRoom = await this.getClassById(classId);
        const students = await classRepo.getStudentsByClassId(classRoom.classId);
        return {
            classId: classRoom.classId,
            className: classRoom.className,
            totalStudents: students.length,
            students
        };
    }
    async addStudentsToClass(classId, studentIdentifiers) {
        const classRoom = await this.getClassById(classId);
        let added = 0;
        let skipped = 0;
        for (const identifier of studentIdentifiers) {
            const student = await classRepo.findStudentByIdOrCode(identifier);
            if (!student) {
                skipped++;
                continue;
            }
            const isMember = await classRepo.findMember(classRoom.classId, student.studentId);
            if (isMember && isMember.status === 'ACTIVE') {
                skipped++;
            } else {
                await classRepo.addStudentToClass(classRoom.classId, student.studentId);
                added++;
            }
        }
        return {
            classId: classRoom.classId,
            added,
            skipped
        };
    }

    async leaveClass(classId, currentUser) {
        const student = await classRepo.findStudentByUserId(currentUser.userId);
        if (!student) {
            const error = new Error('Hồ sơ sinh viên không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        const classRoom = await this.getClassById(classId);
        const member = await classRepo.findMember(classRoom.classId, student.studentId);
        if (!member || member.status !== 'ACTIVE') {
            const error = new Error('Bạn không phải là thành viên đang hoạt động trong lớp này');
            error.statusCode = 400;
            throw error;
        }

        await classRepo.updateMemberStatus(classRoom.classId, student.studentId, 'LEFT');
        return {
            message: 'Rời khỏi lớp học thành công'
        };
    }

    async removeStudentFromClass(classId, studentId, currentUser) {
        const classRoom = await this.getClassById(classId);
        const member = await classRepo.findMember(classRoom.classId, studentId);
        if (!member || member.status !== 'ACTIVE') {
            const error = new Error('Sinh viên không phải là thành viên đang hoạt động của lớp này');
            error.statusCode = 404;
            throw error;
        }

        await classRepo.updateMemberStatus(classRoom.classId, studentId, 'REMOVED');
        return {
            message: 'Đã xóa sinh viên khỏi lớp học thành công'
        };
    }
}

module.exports = new ClassService();
