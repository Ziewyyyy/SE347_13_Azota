const cryto= require('crypto');
const dashboardRepo = require('../repositories/dashboard.repository');
const db = require('../config/database');
const examRepo = require('../repositories/exam.respository');
const assignmentRepo = require('../repositories/assignment.respository');
const userRepo = require('../repositories/user.respository');

class DashboardService {
    async getExamStatistics(examId) {
        const exam = await examRepo.findById(examId);
        if (!exam) {
            const error = new Error('Bài thi không tồn tại');
            error.statusCode = 404;
            throw error;
        }
        const statistics = await dashboardRepo.getExamStatistics(examId);
        return statistics;
    }
    async getUpcommingDeadlines(studentId) {
        const student = await userRepo.findStudentByUserId(studentId);
        if (!student) {
            const error = new Error('Sinh viên không tồn tại');
            error.statusCode = 404;
            throw error;
        }
        const deadlines = await dashboardRepo.getUpcommingDeadlines(studentId);
        return deadlines;
    }
    async getUpcomingExams(studentId) {
        const student = await userRepo.findStudentByUserId(studentId);
        if (!student) {
            const error = new Error('Sinh viên không tồn tại');
            error.statusCode = 404;
            throw error;
        }
        const exams = await dashboardRepo.getUpcomingExams(studentId);
        return exams;
    }
}