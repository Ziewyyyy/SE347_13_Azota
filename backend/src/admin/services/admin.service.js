const userRepo = require('../../auth/repositories/user.repository');
const sessionRepo = require('../../auth/repositories/session.repository');
const adminRepo = require('../repositories/admin.repository');
const db = require('../../config/database');
const { hashPassword } = require('../../utils/hash.util');
const { httpError } = require('../../utils/http-error');

function validateProfileFields(role, changes) {
    const hasInvalidFields = (role === 'ADMIN' && ['code', 'faculty', 'major', 'department'].some(key => key in changes)) ||
        (role === 'STUDENT' && 'department' in changes) ||
        (role === 'TEACHER' && 'major' in changes);
    if (hasInvalidFields) {
        throw httpError(400, 'Thông tin hồ sơ không phù hợp với vai trò');
    }
}

function rethrowUserConflict(error) {
    if (error.code === '23505') throw httpError(409, 'Email hoặc mã hồ sơ đã được sử dụng');
    throw error;
}

class AdminService {
    // 1. Lấy danh sách người dùng có phân trang & bộ lọc
    async getAllUsers({ page, limit, search, role, status }) {
        const offset = (page - 1) * limit;

        const { total, users } = await userRepo.findAllUsers({
            limit,
            offset,
            search,
            role,
            status
        });

        return {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
            users
        };
    }

    async getUser(userId, client) {
        const user = await userRepo.getUserProfile(userId, client);
        if (!user) throw httpError(404, 'Người dùng không tồn tại');
        return user;
    }

    async createUser({ password, ...data }, actorId) {
        validateProfileFields(data.role, data);
        const passwordHash = await hashPassword(password);
        try {
            return await db.transaction(async client => {
                const user = await userRepo.createUserWithProfile({ ...data, passwordHash }, client);
                await adminRepo.recordUserAction(actorId, 'USER_CREATED', user.userId, client);
                return this.getUser(user.userId, client);
            });
        } catch (error) {
            rethrowUserConflict(error);
        }
    }

    async updateUser(userId, changes, actorId) {
        try {
            return await db.transaction(async client => {
                await client.query('SELECT "userId" FROM users WHERE "userId" = $1 FOR UPDATE', [userId]);
                const user = await this.getUser(userId, client);
                validateProfileFields(user.role, changes);
                await adminRepo.updateProfile(user, changes, client);
                await adminRepo.recordUserAction(actorId, 'USER_UPDATED', userId, client);
                return this.getUser(userId, client);
            });
        } catch (error) {
            rethrowUserConflict(error);
        }
    }

    async updateUserStatus(userId, status, actorId) {
        if (userId === actorId && status !== 'ACTIVE') {
            throw httpError(409, 'Không thể tự khóa hoặc vô hiệu hóa tài khoản đang dùng');
        }
        return db.transaction(async client => {
            const { rows: [user] } = await client.query(
                'SELECT "status" FROM users WHERE "userId" = $1 FOR UPDATE', [userId]
            );
            if (!user) throw httpError(404, 'Người dùng không tồn tại');
            if (user.status === status) return this.getUser(userId, client);
            await userRepo.updateUserStatus(userId, status, client);
            if (status !== 'ACTIVE') await sessionRepo.revokeAllUserSessions(userId, client);
            await adminRepo.recordUserAction(actorId, `USER_STATUS_${status}`, userId, client);
            return this.getUser(userId, client);
        });
    }
}

module.exports = new AdminService();
