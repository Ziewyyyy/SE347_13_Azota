const db = require('../config/database');

class AssignmentRepository {
    async create({ classId, teacherId, title, description, fileUrl, startTime, deadline, maxScore, allowLate }) {
        const res = await db.query(
            `INSERT INTO assignments 
             ("classId", "teacherId", "title", "description", "fileUrl", "startTime", "deadline", "maxScore", "allowLate")
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             RETURNING *`,
            [
                classId,
                teacherId,
                title.trim(),
                description ? description.trim() : null,
                fileUrl || null,
                startTime || new Date(),
                deadline,
                maxScore || 10.0,
                allowLate !== undefined ? allowLate : false
            ]
        );
        return res.rows[0];
    }

    async findByClassId(classId, { studentId } = {}) {
        if (studentId) {
            // trả về thông tin bài tập kèm trạng thái nộp bài của sinh viên đó
            const res = await db.query(
                `SELECT a.*, 
                        s."submissionId", s."submittedAt", s."status" AS "submissionStatus", 
                        s."score", s."feedback", s."fileUrl" AS "submittedFileUrl"
                 FROM assignments a
                 LEFT JOIN assignment_submissions s 
                    ON a."assignmentId" = s."assignmentId" AND s."studentId" = $2
                 WHERE a."classId" = $1 AND a."status" != 'ARCHIVED'
                 ORDER BY a."deadline" ASC`,
                [classId, studentId]
            );
            return res.rows;
        } else {
            // Dành cho giảng viên: trả về thông tin bài tập kèm số lượng bài đã nộp
            const res = await db.query(
                `SELECT a.*, 
                        COUNT(s."submissionId")::int AS "submittedCount",
                        (SELECT COUNT(*)::int FROM class_members cm WHERE cm."classId" = a."classId" AND cm."status" = 'ACTIVE') AS "totalStudents"
                 FROM assignments a
                 LEFT JOIN assignment_submissions s ON a."assignmentId" = s."assignmentId"
                 WHERE a."classId" = $1 AND a."status" != 'ARCHIVED'
                 GROUP BY a."assignmentId"
                 ORDER BY a."createdAt" DESC`,
                [classId]
            );
            return res.rows;
        }
    }

    async findById(assignmentId) {
        const res = await db.query(
            `SELECT a.*, c."className", c."classCode", u."fullName" AS "teacherName"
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
        if (data.fileUrl !== undefined) {
            fields.push(`"fileUrl" = $${index++}`);
            values.push(data.fileUrl);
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
            fields.push(`"allowLate" = $${index++}`);
            values.push(data.allowLate);
        }
        if (data.status !== undefined) {
            fields.push(`"status" = $${index++}`);
            values.push(data.status);
        }

        fields.push(`"updatedAt" = CURRENT_TIMESTAMP`);
        values.push(assignmentId);

        const res = await db.query(
            `UPDATE assignments SET ${fields.join(', ')} WHERE "assignmentId" = $${index} RETURNING *`,
            values
        );
        return res.rows[0];
    }

    async softDelete(assignmentId) {
        const res = await db.query(
            `UPDATE assignments SET "status" = 'ARCHIVED', "updatedAt" = CURRENT_TIMESTAMP WHERE "assignmentId" = $1 RETURNING *`,
            [assignmentId]
        );
        return res.rows[0];
    }

    async findSubmission(assignmentId, studentId) {
        const res = await db.query(
            `SELECT s.*, u."fullName", st."studentCode"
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
                    u."fullName" AS "studentName", st."studentCode"
             FROM assignment_submissions s
             INNER JOIN assignments a ON s."assignmentId" = a."assignmentId"
             INNER JOIN students st ON s."studentId" = st."studentId"
             INNER JOIN users u ON st."userId" = u."userId"
             WHERE s."submissionId" = $1`,
            [submissionId]
        );
        return res.rows[0];
    }

    async upsertSubmission({ assignmentId, studentId, content, fileUrl, status }) {
        const res = await db.query(
            `INSERT INTO assignment_submissions ("assignmentId", "studentId", "content", "fileUrl", "status", "submittedAt", "updatedAt")
             VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
             ON CONFLICT ("assignmentId", "studentId") DO UPDATE 
             SET "content" = EXCLUDED."content",
                 "fileUrl" = COALESCE(EXCLUDED."fileUrl", assignment_submissions."fileUrl"),
                 "status" = EXCLUDED."status",
                 "submittedAt" = CURRENT_TIMESTAMP,
                 "updatedAt" = CURRENT_TIMESTAMP
             RETURNING *`,
            [assignmentId, studentId, content || null, fileUrl || null, status]
        );
        return res.rows[0];
    }

    async getSubmissionsByAssignmentId(assignmentId) {
        const res = await db.query(
            `SELECT s."submissionId", s."assignmentId", s."studentId", s."content", s."fileUrl",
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

    async gradeSubmission(submissionId, { score, feedback }) {
        const res = await db.query(
            `UPDATE assignment_submissions
             SET "score" = $1, "feedback" = $2, "status" = 'GRADED', "gradedAt" = CURRENT_TIMESTAMP, "updatedAt" = CURRENT_TIMESTAMP
             WHERE "submissionId" = $3
             RETURNING *`,
            [score, feedback || null, submissionId]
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
