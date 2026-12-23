const crypto = require('crypto');
const classRepo = require('../repositories/class.repository');
const subjectRepo = require('../../subject/repositories/subject.repository');
const db = require('../../config/database');
const { assertClassAccess } = require('../../utils/access.util');
const userRepo = require('../../auth/repositories/user.repository');
const { httpError } = require('../../utils/http-error');

class ClassService {
    // 1. Lấy danh sách lớp
    async getAllClasses(query, currentUser) {
        if (currentUser.role === 'TEACHER') {
            const teacher = await userRepo.findTeacherByUserId(currentUser.userId);
            if (!teacher) return { totalClass: 0, totalStudent: 0, data: [] };
            query.teacherId = teacher.teacherId;
        }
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
    async getClassById(classId, currentUser) {
        const classRoom = await classRepo.findById(classId);
        if (!classRoom) {
            const error = new Error('Lớp học không tồn tại');
            error.statusCode = 404;
            throw error;
        }
        if (currentUser) await assertClassAccess(classRoom, currentUser);
        return classRoom;
    }
    async createClass({ classCode, className, subjectId, teacherId, semester, academicYear }, currentUser) {
        if (currentUser?.role === 'TEACHER') {
            await assertClassAccess({ teacherId }, currentUser, true);
        }
        const subject = await subjectRepo.findById(subjectId);
        if (!subject) {
            const error = new Error('Môn học không tồn tại');
            error.statusCode = 404;
            throw error;
        }
        if (subject.status !== 'ACTIVE') throw httpError(409, 'Không thể mở lớp cho môn học đã vô hiệu hóa');
        await this.assertActiveTeacher(teacherId);
        const existingClass = await classRepo.findByCode(classCode);
        if (existingClass) {
            const error = new Error(`Mã lớp '${classCode}' đã tồn tại`);
            error.statusCode = 409;
            throw error;
        }
        for (let attempt = 0; attempt < 3; attempt++) {
            const inviteCode = 'AZ' + crypto.randomBytes(4).toString('hex').toUpperCase();
            try {
                return await classRepo.create({
                    classCode, className, subjectId: subject.subjectId, teacherId, semester, academicYear, inviteCode
                });
            } catch (error) {
                if (error.constraint === 'classes_classCode_key') {
                    throw httpError(409, `Mã lớp '${classCode}' đã tồn tại`);
                }
                if (error.constraint !== 'classes_inviteCode_key') throw error;
            }
        }
        throw httpError(503, 'Chưa thể cấp mã tham gia lớp. Vui lòng thử lại.');
    }

    async lockManagedClass(classId, currentUser, client) {
        const classRoom = await classRepo.lockClass(classId, client, true);
        if (!classRoom) throw httpError(404, 'Lớp học không tồn tại');
        await assertClassAccess(classRoom, currentUser, true, client);
        return classRoom;
    }

    async updateClass(classId, updateData, currentUser) {
        return db.transaction(async client => {
            const classRoom = await this.lockManagedClass(classId, currentUser, client);
            if (updateData.teacherId && updateData.teacherId !== classRoom.teacherId) {
                if (currentUser.role !== 'ADMIN') throw httpError(403, 'Chỉ Admin được phân công lại giảng viên');
                await this.assertActiveTeacher(updateData.teacherId, client);
            }
            return classRepo.update(classRoom.classId, updateData, client);
        });
    }

    async assertActiveTeacher(teacherId, client = db) {
        const { rows: [teacher] } = await client.query(
            `SELECT u."status" FROM teachers t JOIN users u ON u."userId" = t."userId" WHERE t."teacherId" = $1`,
            [teacherId]
        );
        if (!teacher) throw httpError(404, 'Giảng viên không tồn tại');
        if (teacher.status !== 'ACTIVE') throw httpError(409, 'Giảng viên không hoạt động');
    }
    async joinClassByInviteCode(inviteCode, currentUser) {
        const student = await classRepo.findStudentByUserId(currentUser.userId);
        if (!student) {
            const error = new Error('Không tìm thấy thông tin hồ sơ sinh viên');
            error.statusCode = 404;
            throw error;
        }
        return db.transaction(async client => {
            const classRoom = await classRepo.findByInviteCode(inviteCode, client, true);
            if (!classRoom) throw httpError(404, 'Mã tham gia lớp không hợp lệ hoặc không tồn tại');
            if (classRoom.status !== 'ACTIVE') throw httpError(409, 'Lớp đã đóng hoặc lưu trữ');
            const member = await classRepo.addStudentToClass(classRoom.classId, student.studentId, { client, allowRemoved: false });
            if (!member) throw httpError(409, 'Bạn đã tham gia lớp hoặc cần giảng viên thêm lại');
            return {
                classId: classRoom.classId,
                classCode: classRoom.classCode,
                className: classRoom.className,
                message: 'Tham gia lớp học thành công'
            };
        });
    }
    async getStudentsInClass(classId, currentUser) {
        const classRoom = await this.getClassById(classId);
        await assertClassAccess(classRoom, currentUser, true);
        const students = await classRepo.getStudentsByClassId(classRoom.classId);
        return {
            classId: classRoom.classId,
            className: classRoom.className,
            totalStudents: students.length,
            students
        };
    }
    async addStudentsToClass(classId, studentIdentifiers, currentUser) {
        return db.transaction(async client => {
            const classRoom = await this.lockManagedClass(classId, currentUser, client);
            if (classRoom.status !== 'ACTIVE') throw httpError(409, 'Chỉ thêm sinh viên vào lớp đang hoạt động');
            let added = 0;
            for (const identifier of studentIdentifiers) {
                const student = await classRepo.findStudentByIdOrCode(identifier, client);
                if (!student) continue;
                const member = await classRepo.addStudentToClass(classRoom.classId, student.studentId, { client });
                if (member) added++;
            }
            return { classId: classRoom.classId, added, skipped: studentIdentifiers.length - added };
        });
    }

    async leaveClass(classId, currentUser) {
        const student = await classRepo.findStudentByUserId(currentUser.userId);
        if (!student) {
            const error = new Error('Hồ sơ sinh viên không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        const classRoom = await this.getClassById(classId);
        const updated = await classRepo.updateMemberStatus(classRoom.classId, student.studentId, 'LEFT');
        if (!updated) {
            const error = new Error('Bạn không phải là thành viên đang hoạt động trong lớp này');
            error.statusCode = 400;
            throw error;
        }

        return {
            message: 'Rời khỏi lớp học thành công'
        };
    }

    async removeStudentFromClass(classId, studentId, currentUser) {
        await db.transaction(async client => {
            const classRoom = await this.lockManagedClass(classId, currentUser, client);
            const updated = await classRepo.updateMemberStatus(classRoom.classId, studentId, 'REMOVED', client);
            if (!updated) throw httpError(404, 'Sinh viên không phải là thành viên đang hoạt động của lớp này');
        });
        return {
            message: 'Đã xóa sinh viên khỏi lớp học thành công'
        };
    }
}

module.exports = new ClassService();
