const classRepo = require('../class/repositories/class.repository');
const userRepo = require('../auth/repositories/user.repository');

async function assertClassAccess(classRoom, user, manage = false, client) {
    if (user?.role === 'ADMIN') return;
    if (user?.role === 'TEACHER') {
        const teacher = await userRepo.findTeacherByUserId(user.userId, client);
        if (teacher?.teacherId === classRoom.teacherId) return;
    }
    if (!manage && user?.role === 'STUDENT') {
        const student = await classRepo.findStudentByUserId(user.userId);
        const member = student && await classRepo.findMember(classRoom.classId, student.studentId);
        if (member?.status === 'ACTIVE') return;
    }
    const error = new Error('Bạn không có quyền truy cập lớp học này');
    error.statusCode = 403;
    throw error;
}

module.exports = { assertClassAccess };
