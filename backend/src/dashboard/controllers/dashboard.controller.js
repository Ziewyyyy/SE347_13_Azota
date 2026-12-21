const dashboardService = require('../services/dashboard.service');

class DashboardController {
    async getExamStatistics(req, res, next) {
        try {
            const { examId } = req.params;
            const result = await dashboardService.getExamStatistics(examId, req.user);
            res.status(200).json({
                success: true,
                data: result
            });
        } catch (error) {
            next(error);
        }
    }
    async getUpcommingDeadlines(req, res, next) {
        try {
            const result = await dashboardService.getUpcommingDeadlines(req.user.userId);
            res.status(200).json({
                success: true,
                data: result
            });
        } catch (error) {
            next(error);
        }
    }
    async getUpcomingExams(req, res, next) {
        try {
            const result = await dashboardService.getUpcomingExams(req.user.userId);
            res.status(200).json({
                success: true,
                data: result
            });
        } catch (error) {
            next(error);
        }
    }
    async getTeacherStatistics(req, res, next) {
        try {
            const result = await dashboardService.getTeacherStatistics(req.user.userId);
            res.status(200).json({
                success: true,
                data: result
            });
        } catch (error) {
            next(error);
        }
    }
}
module.exports = new DashboardController();
