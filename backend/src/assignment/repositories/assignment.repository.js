const db = require('../../config/database');

class AssignmentRepository {
    async create({ classId, teacherId, title, description, fileUrl, fileName, startTime, deadline, maxScore, allowLate }) {
        const client = await db.pool.connect();
        try {
            await client.query('BEGIN');

            const res = await client.query(
                `INSERT INTO assignments 
                 ("classId", "teacherId", "title", "description", "startTime", "deadline", "maxScore", "allowLateSubmission")
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                 RETURNING *, "allowLateSubmission" AS "allowLate"`,
                [
                    classId,
                    teacherId,
                    title.trim(),
                    description ? description.trim() : null,
                    startTime || new Date(),
                    deadline,
                    maxScore || 10.0,
                    allowLate !== undefined ? allowLate : false
                ]
            );
            const assignment = res.rows[0];

            if (fileUrl) {
                await client.query(
                    `INSERT INTO assignment_attachments ("assignmentId", "fileName", "fileUrl")
                     VALUES ($1, $2, $3)`,
                    [assignment.assignmentId, fileName || null, fileUrl]
                );
                assignment.fileUrl = fileUrl;
            }

            await client.query('COMMIT');
            return assignment;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async findByClassId(classId, { studentId } = {}) {
        if (studentId) {
            const res = await db.query(
                `SELECT a.*, a."allowLateSubmission" AS "allowLate",
                        (SELECT aa."fileUrl" FROM assignment_attachments aa WHERE aa."assignmentId" = a."assignmentId" ORDER BY aa."createdAt" DESC LIMIT 1) AS "fileUrl",
                        s."submissionId", s."submittedAt", s."status" AS "submissionStatus", 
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

    async findById(assignmentId) {
        const res = await db.query(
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

    async update(assignmentId, data) {
        const client = await db.pool.connect();
        try {
            await client.query('BEGIN');

            const fields = [];
            const values = [];
            let index = 1;

            if (data.title !== undefined) {
                fields.push(`"title" = $${index++}`);
                values.push(data.title.trim());
            }
            if (data.description !== undefined) {
                fields.push(`"description" = $${index++}`);
                values.push(data.description ? data.description.trim() : null);
            }
            if (data.startTime !== undefined) {
                fields.push(`"startTime" = $${index++}`);
                values.push(data.startTime);
            }
            if (data.deadline !== undefined) {
                fields.push(`"deadline" = $${index++}`);
                values.push(data.deadline);
            }
            if (data.maxScore !== undefined) {
                fields.push(`"maxScore" = $${index++}`);
                values.push(data.maxScore);
            }
            if (data.allowLate !== undefined) {
                fields.push(`"allowLateSubmission" = $${index++}`);
                values.push(data.allowLate);
            }
            if (data.status !== undefined) {
                fields.push(`"status" = $${index++}`);
                values.push(data.status);
            }

            fields.push(`"updatedAt" = CURRENT_TIMESTAMP`);
            values.push(assignmentId);

            const res = await client.query(
                `UPDATE assignments SET ${fields.join(', ')} WHERE "assignmentId" = $${index} RETURNING *, "allowLateSubmission" AS "allowLate"`,
                values
            );
            const updated = res.rows[0];

            if (data.fileUrl) {
                await client.query(
                    `INSERT INTO assignment_attachments ("assignmentId", "fileUrl") VALUES ($1, $2)`,
                    [assignmentId, data.fileUrl]
                );
                updated.fileUrl = data.fileUrl;
            }

            await client.query('COMMIT');
            return updated;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async softDelete(assignmentId) {
        const res = await db.query(
            `UPDATE assignments SET "status" = 'INACTIVE', "updatedAt" = CURRENT_TIMESTAMP WHERE "assignmentId" = $1 RETURNING *`,
            [assignmentId]
        );
        return res.rows[0];
    }

    async findSubmission(assignmentId, studentId) {
        const res = await db.query(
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

    async findSubmissionById(submissionId) {
        const res = await db.query(
            `SELECT s.*, a."classId", a."teacherId", a."maxScore", a."title" AS "assignmentTitle",
                    u."fullName" AS "studentName", st."studentCode",
                    (SELECT sf."fileUrl" FROM assignment_submission_files sf WHERE sf."submissionId" = s."submissionId" ORDER BY sf."createdAt" DESC LIMIT 1) AS "fileUrl"
             FROM assignment_submissions s
             INNER JOIN assignments a ON s."assignmentId" = a."assignmentId"
             INNER JOIN students st ON s."studentId" = st."studentId"
             INNER JOIN users u ON st."userId" = u."userId"
             WHERE s."submissionId" = $1`,
            [submissionId]
        );
        return res.rows[0];
    }

    async upsertSubmission({ assignmentId, studentId, content, fileUrl, fileName, status }) {
        const client = await db.pool.connect();
        try {
            await client.query('BEGIN');
            const res = await client.query(
                `INSERT INTO assignment_submissions ("assignmentId", "studentId", "content", "status", "submittedAt")
                 VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
                 ON CONFLICT ("assignmentId", "studentId") DO UPDATE 
                 SET "content" = EXCLUDED."content",
                     "status" = EXCLUDED."status",
                     "submittedAt" = CURRENT_TIMESTAMP
                 RETURNING *`,
                [assignmentId, studentId, content || null, status]
            );
            const submission = res.rows[0];
            if (fileUrl) {
                await client.query(
                    `INSERT INTO assignment_submission_files ("submissionId", "fileName", "fileUrl")
                     VALUES ($1, $2, $3)`,
                    [submission.submissionId, fileName || null, fileUrl]
                );
                submission.fileUrl = fileUrl;
            }

            await client.query('COMMIT');
            return submission;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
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

    async gradeSubmission(submissionId, { score, feedback, gradedBy = null }) {
        const res = await db.query(
            `UPDATE assignment_submissions
             SET "score" = $1, "feedback" = $2, "status" = 'GRADED', "gradedAt" = CURRENT_TIMESTAMP, "gradedBy" = $3
             WHERE "submissionId" = $4
             RETURNING *`,
            [score, feedback || null, gradedBy, submissionId]
        );
        return res.rows[0];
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
