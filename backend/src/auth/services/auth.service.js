const userRepo = require('../repositories/user.repository');
const sessionRepo = require('../repositories/session.repository');
const otpRepo = require('../repositories/otp.repository');

const { hashPassword, comparePassword } = require('../../utils/hash.util');
const { generateAccessToken, generateRefreshToken, verifyRefreshToken } = require('../../utils/jwt.util');
const { generateOtp } = require('../../utils/otp.util');
const { sendOtpEmail } = require('../../utils/email.util');
const { uploadToCloudinary } = require('../../config/cloudinary');

const USER_STATUS = require('../../constants/user-status');

class AuthService {
    async sendRegisterOtp(email) {
        if (!email) {
            const error = new Error('Email không được để trống');
            error.statusCode = 400;
            throw error;
        }

        const existing = await userRepo.findByEmail(email);
        if (existing) {
            const error = new Error('Email đã được đăng ký');
            error.statusCode = 409;
            throw error;
        }

        const otpCode = generateOtp();
        await otpRepo.saveOtp(email, otpCode, 5);
        await sendOtpEmail(email, otpCode, 'REGISTER');

        return {
            message: 'Mã xác thực OTP đã được gửi đến email của bạn'
        };
    }

    async sendForgotPasswordOtp(email) {
        if (!email) {
            const error = new Error('Email không được để trống');
            error.statusCode = 400;
            throw error;
        }

        const user = await userRepo.findByEmail(email);
        if (!user) {
            const error = new Error('Email này chưa được đăng ký trong hệ thống');
            error.statusCode = 404;
            throw error;
        }

        const otpCode = generateOtp();
        await otpRepo.saveOtp(email, otpCode, 5);
        await sendOtpEmail(email, otpCode, 'FORGOT_PASSWORD');

        return {
            message: 'Mã xác thực đặt lại mật khẩu đã được gửi đến email của bạn'
        };
    }

    async resetPassword({ email, otp, newPassword }) {
        const user = await userRepo.findByEmail(email);
        if (!user) {
            const error = new Error('Email không tồn tại trong hệ thống');
            error.statusCode = 404;
            throw error;
        }

        const validOtp = await otpRepo.verifyOtp(email, otp);
        if (!validOtp) {
            const error = new Error('Mã OTP không chính xác hoặc đã hết hạn');
            error.statusCode = 400;
            throw error;
        }

        const newPasswordHash = await hashPassword(newPassword);
        await userRepo.updatePassword(user.userId, newPasswordHash);
        await sessionRepo.revokeAllUserSessions(user.userId);
        await otpRepo.deleteOtp(email);

        return {
            message: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.'
        };
    }

    async register({ email, otp, password, fullName, role, code }) {
        if (!otp) {
            const error = new Error('OTP is required');
            error.statusCode = 400;
            throw error;
        }
        const existing = await userRepo.findByEmail(email);
        if (existing) {
            const error = new Error('Email đã được đăng ký.');
            error.statusCode = 409;
            throw error;
        }

        if (code && code.trim()) {
            const existingCode = await userRepo.findByCode(code.trim(), role);
            if (existingCode) {
                const roleLabel = role === 'STUDENT' ? 'sinh viên' : 'giảng viên';
                const error = new Error(`Mã ${roleLabel} '${code.trim()}' đã tồn tại.`);
                error.statusCode = 409;
                throw error;
            }
        }

        if (otp) {
            const validOtp = await otpRepo.verifyOtp(email, otp);
            if (!validOtp) {
                const error = new Error('Mã OTP không chính xác hoặc đã hết hạn');
                error.statusCode = 400;
                throw error;
            }
        }

        const passwordHash = await hashPassword(password);
        let user;
        try {
            user = await userRepo.registerUserWithProfile({ email, passwordHash, fullName, role, code });
        } catch (error) {
            if (error.code !== '23505') throw error;
            const conflict = new Error('Email hoặc mã hồ sơ đã được sử dụng');
            conflict.statusCode = 409;
            throw conflict;
        }

        if (otp) {
            await otpRepo.deleteOtp(email);
        }

        return { user };
    }

    async login({ identifier, email, password }) {
        const loginIdentifier = (identifier || email || '').trim();
        if (!loginIdentifier) {
            const error = new Error('Vui lòng nhập Email, Mã số sinh viên hoặc Mã số giảng viên');
            error.statusCode = 400;
            throw error;
        }

        const users = await userRepo.findByIdentifier(loginIdentifier);

        if (!users || users.length === 0) {
            const error = new Error('Tài khoản hoặc mật khẩu không chính xác');
            error.statusCode = 401;
            throw error;
        }

        // Trường hợp hy hữu: trùng mã giữa sinh viên và giảng viên
        if (users.length > 1) {
            const error = new Error('Mã số này trùng lặp giữa sinh viên và giảng viên. Vui lòng sử dụng Email để đăng nhập.');
            error.statusCode = 409;
            throw error;
        }

        const user = users[0];

        if (user.status !== USER_STATUS.ACTIVE) {
            const error = new Error('Tài khoản đã bị khóa hoặc vô hiệu hóa');
            error.statusCode = 403;
            throw error;
        }

        const isMatch = await comparePassword(password, user.passwordHash || user.password_hash);
        if (!isMatch) {
            const error = new Error('Tài khoản hoặc mật khẩu không chính xác');
            error.statusCode = 401;
            throw error;
        }

        const payload = { userId: user.userId, email: user.email, role: user.role, authVersion: user.authVersion };
        const refreshToken = generateRefreshToken(payload);

        const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
        const session = await sessionRepo.createSession({
            userId: user.userId, refreshTokenHash: refreshToken, expiresAt, authVersion: user.authVersion
        });
        if (!session) {
            const error = new Error('Trạng thái tài khoản đã thay đổi. Vui lòng đăng nhập lại');
            error.statusCode = 403;
            throw error;
        }

        return {
            accessToken: generateAccessToken(payload),
            refreshToken,
            user: {
                userId: user.userId,
                email: user.email,
                fullName: user.fullName,
                role: user.role,
                avatarUrl: user.avatarUrl,
                studentId: user.studentId,
                teacherId: user.teacherId,
                code: user.studentCode || user.teacherCode || null
            }
        };
    }

    async refreshToken(refreshToken) {
        if (!refreshToken) {
            const error = new Error('Refresh Token không được để trống');
            error.statusCode = 400;
            throw error;
        }
        let payload;
        try {
            payload = verifyRefreshToken(refreshToken);
        } catch (err) {
            const error = new Error('Refresh Token hết hạn hoặc không hợp lệ');
            error.statusCode = 401;
            throw error;
        }
        const user = await sessionRepo.findValidSession(refreshToken);
        if (!user || user.userId !== payload.userId || (payload.authVersion ?? 0) !== user.authVersion) {
            const error = new Error('Phiên đăng nhập đã bị thu hồi hoặc không tồn tại');
            error.statusCode = 401;
            throw error;
        }
        if (user.status !== USER_STATUS.ACTIVE) {
            const error = new Error('Tài khoản không hoạt động');
            error.statusCode = 403;
            throw error;
        }
        const accessToken = generateAccessToken({
            userId: user.userId, email: user.email, role: user.role, authVersion: user.authVersion
        });
        return { accessToken };
    }

    async logout(refreshToken) {
        if (!refreshToken) {
            const error = new Error('Refresh Token không được để trống');
            error.statusCode = 400;
            throw error;
        }
        await sessionRepo.revokeSession(refreshToken);
        return { message: 'Đăng xuất thành công' };
    }

    async changePassword(userId, { oldPassword, newPassword }) {
        const user = await userRepo.findById(userId);
        if (!user) {
            const error = new Error('Người dùng không tồn tại');
            error.statusCode = 404;
            throw error;
        }
        const isMatch = await comparePassword(oldPassword, user.passwordHash || user.password_hash);
        if (!isMatch) {
            const error = new Error('Mật khẩu cũ không chính xác');
            error.statusCode = 400;
            throw error;
        }
        const newPasswordHash = await hashPassword(newPassword);
        await userRepo.updatePassword(userId, newPasswordHash);
        return { message: 'Đổi mật khẩu thành công' };
    }

    async updateProfile(userId, { fullName, avatarBuffer }) {
        let avatarUrl = undefined;
        if (avatarBuffer) {
            avatarUrl = await uploadToCloudinary(avatarBuffer, 'azota/avatars');
        }
        const updatedUser = await userRepo.updateProfile(userId, { fullName, avatarUrl });
        return {
            user: updatedUser,
            message: 'Cập nhật thông tin cá nhân thành công'
        };
    }

    async getMe(userId) {
        const user = await userRepo.getUserProfile(userId);
        if (!user) {
            const error = new Error('Người dùng không tồn tại');
            error.statusCode = 404;
            throw error;
        }
        return user;
    }

     async getAllUsers({ page = 1, limit = 20, search, role, status }) {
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

module.exports = new AuthService();
