const dashboardRepo = require('../repositories/dashboard.repository');
const examRepo = require('../../exam/repositories/exam.repository');
const examService = require('../../exam/services/exam.service');
const assignmentRepo = require('../../assignment/repositories/assignment.repository');
const userRepo = require('../../auth/repositories/user.repository');
const { assertClassAccess } = require('../../utils/access.util');

class DashboardService {
    async getExamStatistics(examId, currentUser) {
        const exam = await examRepo.findById(examId);
        if (!exam) {
            const error = new Error('Bài thi không tồn tại');
            error.statusCode = 404;
            throw error;
        }
        await assertClassAccess(exam, currentUser, true);
        await examService.autoSubmitExpiredAttempts({ examId });
        const statistics = await dashboardRepo.getExamStatistics(examId);
        return statistics;
    }
    async getUpcommingDeadlines(userId) {
        const student = await userRepo.findStudentByUserId(userId);
        if (!student) {
            const error = new Error('Sinh viên không tồn tại');
            error.statusCode = 404;
            throw error;
        }
        const deadlines = await dashboardRepo.getUpcommingDeadlines(student.studentId);
        return deadlines;
    }
    async getUpcomingExams(userId) {
        const student = await userRepo.findStudentByUserId(userId);
        if (!student) {
            const error = new Error('Sinh viên không tồn tại');
            error.statusCode = 404;
            throw error;
        }
        const exams = await dashboardRepo.getUpcomingExams(student.studentId);
        return exams;
    }
    async getTeacherStatistics(userId) {
        const teacher = await userRepo.findTeacherByUserId(userId);
        if (!teacher) {
            const error = new Error('Giáo viên không tồn tại');
            error.statusCode = 404;
            throw error;
        }
        const statistics = await dashboardRepo.getTeacherStatistics(teacher.teacherId);
        return statistics;
    }
}
module.exports = new DashboardService();
