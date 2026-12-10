const { z } = require('zod');
const ROLES = require('../../constants/roles');

const sendOtpSchema = z.object({ email: z.email() });

const registerSchema = z.object({
    email: z.string().email('Email không đúng định dạng'),
    password: z.string().min(8, 'Password phải từ 8 ký tự trở lên'),
    fullName: z.string().min(2, 'Họ và tên không được để trống'),
    role: z.enum([ROLES.STUDENT, ROLES.TEACHER], { errorMap: () => ({ message: 'Vai trò phải là STUDENT hoặc TEACHER' }) }),
    code: z.string().trim().optional(),
    otp: z.string().trim().regex(/^\d{6}$/, 'OTP must contain 6 digits'),
});

const loginSchema = z.object({
    identifier: z.string().trim().min(1, 'Email hoặc mã số không được để trống').optional(),
    email: z.string().trim().optional(),
    password: z.string().min(1, 'Mật khẩu không được để trống'),
}).refine(data => Boolean(data.identifier || data.email), {
    message: 'Vui lòng nhập Email, Mã số sinh viên hoặc Mã số giảng viên',
    path: ['identifier']
});

const changePasswordSchema = z.object({
    oldPassword: z.string().min(1, 'Vui lòng nhập mật khẩu cũ'),
    newPassword: z.string().min(8, 'Mật khẩu mới phải từ 8 ký tự trở lên'),
});

const forgotPasswordOtpSchema = z.object({
    email: z.string().email('Email không đúng định dạng'),
});

const resetPasswordSchema = z.object({
    email: z.string().email('Email không đúng định dạng'),
    otp: z.string().trim().regex(/^\d{6}$/, 'OTP must contain 6 digits'),
    newPassword: z.string().min(8, 'Mật khẩu mới phải từ 8 ký tự trở lên'),
});

module.exports = {
    sendOtpSchema,
    registerSchema,
    loginSchema,
    changePasswordSchema,
    forgotPasswordOtpSchema,
    resetPasswordSchema
};
