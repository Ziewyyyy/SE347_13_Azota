const {z}= require('zod');

const updateUserStatusSchema = z.object({
    status: z.enum(['ACTIVE', 'LOCKED', 'DISABLED'], {
        errorMap: () => ({ message: 'Trạng thái người dùng phải là ACTIVE, LOCKED hoặc DISABLED' })
    })
});

module.exports = { updateUserStatusSchema };