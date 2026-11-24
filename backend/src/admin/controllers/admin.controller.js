const adminService = require('../services/admin.service');
const { updateUserStatusSchema } = require('../validators/admin.validator');

class AdminController {
    async getAllUsers(req, res, next) {
        try {
            const { page, limit, search, role, status } = req.query;
            const result = await adminService.getAllUsers({ page, limit, search, role, status });
            res.status(200).json({
                success: true,
                ...result
            });
        } catch (err) {
            next(err);
        }
    }
    async updateUserStatus(req, res, next) {
        try {
            const { userId } = req.params;
            const validated = updateUserStatusSchema.parse(req.body);
            const updatedUser = await adminService.updateUserStatus(userId, validated.status);
            res.status(200).json({
                success: true,
                data: updatedUser
            });
        } catch (err) {
            next(err);
        }
    }
}
module.exports = new AdminController();