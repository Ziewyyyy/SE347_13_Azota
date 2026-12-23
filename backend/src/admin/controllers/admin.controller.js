const adminService = require('../services/admin.service');
const adminRepo = require('../repositories/admin.repository');
const { createUserSchema, updateUserSchema, updateUserStatusSchema, listUsersSchema, listAuditLogsSchema } = require('../validators/admin.validator');

class AdminController {
    async getAllUsers(req, res, next) {
        try {
            const result = await adminService.getAllUsers(listUsersSchema.parse(req.query));
            res.status(200).json({
                success: true,
                ...result
            });
        } catch (err) {
            next(err);
        }
    }
    async getUser(req, res, next) {
        try {
            const data = await adminService.getUser(req.params.userId);
            res.json({ success: true, data });
        } catch (error) {
            next(error);
        }
    }

    async createUser(req, res, next) {
        try {
            const data = await adminService.createUser(createUserSchema.parse(req.body), req.user.userId);
            res.status(201).json({ success: true, data });
        } catch (error) {
            next(error);
        }
    }

    async updateUser(req, res, next) {
        try {
            const data = await adminService.updateUser(req.params.userId, updateUserSchema.parse(req.body), req.user.userId);
            res.json({ success: true, data });
        } catch (error) {
            next(error);
        }
    }

    async getDashboard(req, res, next) {
        try {
            res.json({ success: true, data: await adminRepo.getDashboard() });
        } catch (error) {
            next(error);
        }
    }

    async listAuditLogs(req, res, next) {
        try {
            const pagination = listAuditLogsSchema.parse(req.query);
            const data = await adminRepo.listAuditLogs(pagination);
            res.json({ success: true, ...pagination, data });
        } catch (error) {
            next(error);
        }
    }

    async updateUserStatus(req, res, next) {
        try {
            const { userId } = req.params;
            const validated = updateUserStatusSchema.parse(req.body);
            const updatedUser = await adminService.updateUserStatus(userId, validated.status, req.user.userId);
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
