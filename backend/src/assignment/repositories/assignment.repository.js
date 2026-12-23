const db = require('../../config/database');

class AssignmentRepository {
    async create(data, client) {
        const { classId, teacherId, title, description, fileUrl, fileName, startTime, deadline,
            maxScore, allowLate, allowResubmission } = data;
        const { rows: [assignment] } = await client.query(
            `INSERT INTO assignments
             ("classId", "teacherId", "title", "description", "startTime", "deadline", "maxScore", "allowLateSubmission", "allowResubmission")
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             RETURNING *, "allowLateSubmission" AS "allowLate"`,
            [classId, teacherId, title, description || null, startTime, deadline, maxScore, allowLate, allowResubmission]
        );
        if (fileUrl) {
            await client.query(
                'INSERT INTO assignment_attachments ("assignmentId", "fileName", "fileUrl") VALUES ($1, $2, $3)',
                [assignment.assignmentId, fileName, fileUrl]
            );
            assignment.fileUrl = fileUrl;
        }
        return assignment;
    }

    async findByClassId(classId, { studentId } = {}) {
        if (studentId) {
            const res = await db.query(
                `SELECT a.*, a."allowLateSubmission" AS "allowLate",
                        (SELECT aa."fileUrl" FROM assignment_attachments aa WHERE aa."assignmentId" = a."assignmentId" ORDER BY aa."createdAt" DESC LIMIT 1) AS "fileUrl",
                        s."submissionId", s."submittedAt", COALESCE(s."status", 'NOT_SUBMITTED') AS "submissionStatus",
                        s."score", s."feedback",
                        (SELECT sf."fileUrl" FROM assignment_submission_files sf WHERE sf."submissionId" = s."submissionId" ORDER BY sf."createdAt" DESC LIMIT 1) AS "submittedFileUrl"
                 FROM assignments a
                 LEFT JOIN assignment_submissions s 
                    ON a."assignmentId" = s."assignmentId" AND s."studentId" = $2
                 WHERE a."classId" = $1 AND a."status" = 'ACTIVE'
                 ORDER BY a."deadline" ASC`,
                [classId, studentId]
            );
            return res.rows;
        } else {
            const res = await db.query(
                `SELECT a.*, a."allowLateSubmission" AS "allowLate",
                        (SELECT aa."fileUrl" FROM assignment_attachments aa WHERE aa."assignmentId" = a."assignmentId" ORDER BY aa."createdAt" DESC LIMIT 1) AS "fileUrl",
                        COUNT(s."submissionId")::int AS "submittedCount",
                        (SELECT COUNT(*)::int FROM class_members cm WHERE cm."classId" = a."classId" AND cm."status" = 'ACTIVE') AS "totalStudents"
                 FROM assignments a
                 LEFT JOIN assignment_submissions s ON a."assignmentId" = s."assignmentId"
                 WHERE a."classId" = $1 AND a."status" = 'ACTIVE'
                 GROUP BY a."assignmentId"
                 ORDER BY a."createdAt" DESC`,
                [classId]
            );
            return res.rows;
        }
    }

    async findById(assignmentId, client = db) {
        const res = await client.query(
            `SELECT a.*, a."allowLateSubmission" AS "allowLate",
                    c."className", c."classCode", u."fullName" AS "teacherName",
                    (SELECT aa."fileUrl" FROM assignment_attachments aa WHERE aa."assignmentId" = a."assignmentId" ORDER BY aa."createdAt" DESC LIMIT 1) AS "fileUrl"
             FROM assignments a
             INNER JOIN classes c ON a."classId" = c."classId"
             INNER JOIN teachers t ON a."teacherId" = t."teacherId"
             INNER JOIN users u ON t."userId" = u."userId"
             WHERE a."assignmentId" = $1`,
            [assignmentId]
        );
        return res.rows[0];
    }

    async update(assignmentId, data, client) {
        const fields = [];
        const values = [];
        const updates = {
            title: data.title,
            description: data.description === '' ? null : data.description,
            startTime: data.startTime,
            deadline: data.deadline,
            maxScore: data.maxScore,
            allowLateSubmission: data.allowLate,
            allowResubmission: data.allowResubmission
        };
        for (const [column, value] of Object.entries(updates)) {
            if (value === undefined) continue;
            values.push(value);
            fields.push(`"${column}" = $${values.length}`);
        }
        fields.push('"updatedAt" = CURRENT_TIMESTAMP');
        values.push(assignmentId);
        await client.query(
            `UPDATE assignments SET ${fields.join(', ')} WHERE "assignmentId" = $${values.length}`,
            values
        );

        if (data.fileUrl) {
            await client.query(
                'INSERT INTO assignment_attachments ("assignmentId", "fileUrl", "fileName") VALUES ($1, $2, $3)',
                [assignmentId, data.fileUrl, data.fileName]
            );
        }
        return this.findById(assignmentId, client);
    }

    async softDelete(assignmentId, client) {
        const res = await client.query(
            `UPDATE assignments SET "status" = 'INACTIVE', "updatedAt" = CURRENT_TIMESTAMP WHERE "assignmentId" = $1 RETURNING *`,
            [assignmentId]
        );
        return res.rows[0];
    }

    async findSubmission(assignmentId, studentId, client = db) {
        const res = await client.query(
            `SELECT s.*, u."fullName", st."studentCode",
                    (SELECT sf."fileUrl" FROM assignment_submission_files sf WHERE sf."submissionId" = s."submissionId" ORDER BY sf."createdAt" DESC LIMIT 1) AS "fileUrl"
             FROM assignment_submissions s
             INNER JOIN students st ON s."studentId" = st."studentId"
             INNER JOIN users u ON st."userId" = u."userId"
             WHERE s."assignmentId" = $1 AND s."studentId" = $2`,
            [assignmentId, studentId]
        );
        return res.rows[0];
    }

    async findSubmissionAssignmentId(submissionId) {
        const res = await db.query(
            'SELECT "assignmentId" FROM assignment_submissions WHERE "submissionId" = $1',
            [submissionId]
        );
        return res.rows[0]?.assignmentId;
    }

    async upsertSubmission({ assignmentId, studentId, content, status, mayReplace, submittedAt }, client) {
        const res = await client.query(
            `INSERT INTO assignment_submissions ("assignmentId", "studentId", "content", "status", "submittedAt")
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT ("assignmentId", "studentId") DO UPDATE
             SET "content" = EXCLUDED."content",
                 "status" = EXCLUDED."status",
                 "submittedAt" = EXCLUDED."submittedAt",
                 "score" = NULL, "feedback" = NULL, "gradedAt" = NULL, "gradedBy" = NULL
             WHERE $6::boolean
             RETURNING *`,
            [assignmentId, studentId, content || null, status, submittedAt, mayReplace]
        );
        return res.rows[0];
    }

    async addSubmissionFile(submissionId, fileUrl, fileName, client) {
        await client.query(
            'INSERT INTO assignment_submission_files ("submissionId", "fileName", "fileUrl") VALUES ($1, $2, $3)',
            [submissionId, fileName || null, fileUrl]
        );
    }

    async getSubmissionsByAssignmentId(assignmentId) {
        const res = await db.query(
            `SELECT s."submissionId", s."assignmentId", s."studentId", s."content",
                    (SELECT sf."fileUrl" FROM assignment_submission_files sf WHERE sf."submissionId" = s."submissionId" ORDER BY sf."createdAt" DESC LIMIT 1) AS "fileUrl",
                    s."submittedAt", s."status", s."score", s."feedback", s."gradedAt",
                    u."fullName", u."email", u."avatarUrl", st."studentCode", st."faculty", st."major"
             FROM assignment_submissions s
             INNER JOIN students st ON s."studentId" = st."studentId"
             INNER JOIN users u ON st."userId" = u."userId"
             WHERE s."assignmentId" = $1
             ORDER BY s."submittedAt" DESC`,
            [assignmentId]
        );
        return res.rows;
    }

    async gradeSubmission(submissionId, { score, feedback, gradedBy = null }, client) {
        const res = await client.query(
            `UPDATE assignment_submissions
             SET "score" = $1, "feedback" = $2, "status" = 'GRADED', "gradedAt" = CURRENT_TIMESTAMP, "gradedBy" = $3
             WHERE "submissionId" = $4
             RETURNING *`,
            [score, feedback || null, gradedBy, submissionId]
        );
        return res.rows[0];
    }

    async lockAssignment(assignmentId, client, exclusive) {
        const { rows: [assignment] } = await client.query(
            `SELECT a.*, c."teacherId" AS "classTeacherId", a."allowLateSubmission" AS "allowLate"
             FROM assignments a JOIN classes c ON c."classId" = a."classId"
             WHERE a."assignmentId" = $1 FOR ${exclusive ? 'UPDATE' : 'SHARE'} OF a FOR SHARE OF c`,
            [assignmentId]
        );
        return assignment;
    }

    async hasGradeAbove(assignmentId, maxScore, client) {
        const res = await client.query(
            'SELECT 1 FROM assignment_submissions WHERE "assignmentId" = $1 AND "score" > $2 LIMIT 1',
            [assignmentId, maxScore]
        );
        return res.rowCount > 0;
    }

    async findTeacherByUserId(userId) {
        const res = await db.query(`SELECT * FROM teachers WHERE "userId" = $1`, [userId]);
        return res.rows[0];
    }

    async findStudentByUserId(userId) {
        const res = await db.query(`SELECT * FROM students WHERE "userId" = $1`, [userId]);
        return res.rows[0];
    }
}

module.exports = new AssignmentRepository();
