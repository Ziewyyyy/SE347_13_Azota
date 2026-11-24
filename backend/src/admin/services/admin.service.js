const userRepo = require('../../auth/repositories/user.respository');

class AdminService {
    // 1. Lấy danh sách người dùng có phân trang & bộ lọc
    async getAllUsers({ page = 1, limit = 20, search, role, status } = {}) {
        const pageNum = Math.max(1, parseInt(page) || 1);
        const limitNum = Math.max(1, parseInt(limit) || 20);
        const offset = (pageNum - 1) * limitNum;

        const { total, users } = await userRepo.findAllUsers({
            limit: limitNum,
            offset,
            search,
            role,
            status
        });

        return {
            page: pageNum,
            limit: limitNum,
            total,
            totalPages: Math.ceil(total / limitNum),
            users
        };
    }

    // 2. Khóa / Mở khóa tài khoản
    async updateUserStatus(userId, status) {
        const user = await userRepo.findById(userId);
        if (!user) {
            const error = new Error('Người dùng không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        const updated = await userRepo.updateUserStatus(userId, status);
        return updated;
    }
}

module.exports = new AdminService();
