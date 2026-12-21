const { z } = require('zod');

const dateTime = z.iso.datetime({ offset: true });
const booleanField = z.preprocess(value => {
    if (value === 'true') return true;
    if (value === 'false') return false;
    return value;
}, z.boolean());
const points = z.preprocess(value => {
    if (typeof value === 'string' && /^\d+(\.\d{1,2})?$/.test(value.trim())) return Number(value);
    return value;
}, z.number().min(0).max(999.99).multipleOf(0.01));

const createAssignmentSchema = z.object({
    title: z.string().trim().min(3).max(255),
    description: z.string().trim().optional(),
    startTime: dateTime.optional(),
    deadline: dateTime,
    maxScore: points.refine(value => value >= 1).default(10),
    allowLate: booleanField.default(false),
    allowResubmission: booleanField.default(false)
});
const updateAssignmentSchema = z.object({
    title: z.string().trim().min(3).max(255).optional(),
    description: z.string().trim().optional(),
    startTime: dateTime.optional(),
    deadline: dateTime.optional(),
    maxScore: points.refine(value => value >= 1).optional(),
    allowLate: booleanField.optional(),
    allowResubmission: booleanField.optional()
});

const submitAssignmentSchema = z.object({
    content: z.string().trim().optional()
});

// Chấm bài tập
const gradeSubmissionSchema = z.object({
    score: points,
    feedback: z.string().trim().optional()
});

module.exports = {
    createAssignmentSchema,
    updateAssignmentSchema,
    submitAssignmentSchema,
    gradeSubmissionSchema
};
