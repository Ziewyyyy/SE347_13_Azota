const { z } = require('zod');

const status = z.enum(['ACTIVE', 'LOCKED', 'DISABLED']);
const role = z.enum(['ADMIN', 'TEACHER', 'STUDENT']);
const email = z.string().trim().toLowerCase().max(255).email();
const fullName = z.string().trim().min(2).max(100);
const profileFields = {
    code: z.string().trim().min(1).max(50).nullable().optional(),
    faculty: z.string().trim().min(1).max(100).nullable().optional(),
    major: z.string().trim().min(1).max(100).nullable().optional(),
    department: z.string().trim().min(1).max(100).nullable().optional()
};
const paginationFields = {
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20)
};

const createUserSchema = z.strictObject({
    email,
    fullName,
    role,
    password: z.string().min(8).refine(value => Buffer.byteLength(value) <= 72, 'Mật khẩu không được vượt 72 byte'),
    ...profileFields
});
const updateUserSchema = z.strictObject({
    email: email.optional(),
    fullName: fullName.optional(),
    ...profileFields
}).refine(body => Object.keys(body).length > 0, 'Cần ít nhất một trường để cập nhật');
const listUsersSchema = z.object({
    ...paginationFields,
    role: role.optional(),
    status: status.optional(),
    search: z.string().trim().max(255).optional()
});
const listAuditLogsSchema = z.object(paginationFields);

const updateUserStatusSchema = z.strictObject({ status });

module.exports = { createUserSchema, updateUserSchema, updateUserStatusSchema, listUsersSchema, listAuditLogsSchema };
