const db = require('../config/database');

class ExamRepository {
    async create({ classId, teacherId, title, description, startTime, endTime, durationMinutes, maxAttempts, totalScore, shuffleQuestions, shuffleAnswers, resultMode }) {
        const res = await db.query(
            `INSERT INTO exams 
             ("classId", "teacherId", "title", "description", "startTime", "endTime", "durationMinutes", 
              "maxAttempts", "totalScore", "shuffleQuestions", "shuffleAnswers", "resultMode")
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
             RETURNING *`,
            [
                classId,
                teacherId,
                title.trim(),
                description ? description.trim() : null,
                startTime,
                endTime,
                durationMinutes,
                maxAttempts || 1,
                totalScore || 10.00,
                Boolean(shuffleQuestions),
                Boolean(shuffleAnswers),
                resultMode || 'VIEW_AFTER_CLOSE'
            ]
        );
        return res.rows[0];
    }

    async addQuestionsToExam(examId, questions) {
        const client = await db.pool.connect();
        try {
            await client.query('BEGIN');
            const created = [];
            for (let i = 0; i < questions.length; i++) {
                const q = questions[i];
                const res = await client.query(
                    `INSERT INTO exam_questions ("examId", "questionId", "score", "orderIndex")
                     VALUES ($1, $2, $3, $4)
                     ON CONFLICT ("examId", "questionId") DO UPDATE
                     SET "score" = EXCLUDED."score", "orderIndex" = EXCLUDED."orderIndex"
                     RETURNING *`,
                    [examId, q.questionId, q.score || 1.00, q.orderIndex !== undefined ? q.orderIndex : i]
                );
                created.push(res.rows[0]);
            }
            await client.query('COMMIT');
            return created;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async findByClassId(classId, { studentId } = {}) {
        if (studentId) {
            // Danh sách bài thi kèm số lượt thi sinh viên đã thực hiện
            const res = await db.query(
                `SELECT e.*, 
                        COUNT(ea."attemptId")::int AS "myAttemptsCount",
                        MAX(ea."score") AS "myHighestScore"
                 FROM exams e
                 LEFT JOIN exam_attempts ea ON e."examId" = ea."examId" AND ea."studentId" = $2
                 WHERE e."classId" = $1 AND e."status" != 'DRAFT'
                 GROUP BY e."examId"
                 ORDER BY e."startTime" ASC`,
                [classId, studentId]
            );
            return res.rows;
        } else {
            // Giảng viên xem toàn bộ bài thi
            const res = await db.query(
                `SELECT e.*,
                        COUNT(DISTINCT ea."studentId")::int AS "participatedStudents",
                        COUNT(DISTINCT eq."questionId")::int AS "questionCount"
                 FROM exams e
                 LEFT JOIN exam_attempts ea ON e."examId" = ea."examId"
                 LEFT JOIN exam_questions eq ON e."examId" = eq."examId"
                 WHERE e."classId" = $1
                 GROUP BY e."examId"
                 ORDER BY e."createdAt" DESC`,
                [classId]
            );
            return res.rows;
        }
    }

    async findById(examId) {
        const res = await db.query(
            `SELECT e.*, c."className", c."classCode", u."fullName" AS "teacherName"
             FROM exams e
             INNER JOIN classes c ON e."classId" = c."classId"
             INNER JOIN teachers t ON e."teacherId" = t."teacherId"
             INNER JOIN users u ON t."userId" = u."userId"
             WHERE e."examId" = $1`,
            [examId]
        );
        return res.rows[0];
    }

    async getExamQuestions(examId, includeCorrectAnswers = false) {
        const qRes = await db.query(
            `SELECT eq."examQuestionId", eq."examId", eq."score", eq."orderIndex",
                    q."questionId", q."type", q."content", q."difficulty"
             FROM exam_questions eq
             INNER JOIN questions q ON eq."questionId" = q."questionId"
             WHERE eq."examId" = $1 AND q."status" = 'ACTIVE'
             ORDER BY eq."orderIndex" ASC`,
            [examId]
        );
        const questions = qRes.rows;

        for (const question of questions) {
            const optQuery = includeCorrectAnswers
                ? `SELECT "optionId", "content", "isCorrect", "orderIndex" FROM question_options WHERE "questionId" = $1 ORDER BY "orderIndex" ASC`
                : `SELECT "optionId", "content", "orderIndex" FROM question_options WHERE "questionId" = $1 ORDER BY "orderIndex" ASC`;
            const optRes = await db.query(optQuery, [question.questionId]);
            question.options = optRes.rows;
        }

        return questions;
    }

    async updateStatus(examId, status) {
        const res = await db.query(
            `UPDATE exams SET "status" = $1, "updatedAt" = CURRENT_TIMESTAMP WHERE "examId" = $2 RETURNING *`,
            [status, examId]
        );
        return res.rows[0];
    }

    // --- ATTEMPTS & ANSWERS ---

    async countAttempts(examId, studentId) {
        const res = await db.query(
            `SELECT COUNT(*)::int AS count FROM exam_attempts WHERE "examId" = $1 AND "studentId" = $2`,
            [examId, studentId]
        );
        return res.rows[0].count;
    }

    async findActiveAttempt(examId, studentId) {
        const res = await db.query(
            `SELECT * FROM exam_attempts 
             WHERE "examId" = $1 AND "studentId" = $2 AND "status" = 'IN_PROGRESS'`,
            [examId, studentId]
        );
        return res.rows[0];
    }

    async createAttempt({ examId, studentId }) {
        const res = await db.query(
            `INSERT INTO exam_attempts ("examId", "studentId", "status", "startedAt")
             VALUES ($1, $2, 'IN_PROGRESS', CURRENT_TIMESTAMP)
             RETURNING *`,
            [examId, studentId]
        );
        return res.rows[0];
    }

    async findAttemptById(attemptId) {
        const res = await db.query(
            `SELECT ea.*, e."durationMinutes", e."totalScore", e."resultMode", e."title" AS "examTitle",
                    e."endTime" AS "examEndTime", e."teacherId", e."classId",
                    u."fullName" AS "studentName", st."studentCode"
             FROM exam_attempts ea
             INNER JOIN exams e ON ea."examId" = e."examId"
             INNER JOIN students st ON ea."studentId" = st."studentId"
             INNER JOIN users u ON st."userId" = u."userId"
             WHERE ea."attemptId" = $1`,
            [attemptId]
        );
        return res.rows[0];
    }

    async saveStudentAnswer({ attemptId, questionId, selectedOptions, essayAnswer }) {
        const res = await db.query(
            `INSERT INTO student_answers ("attemptId", "questionId", "selectedOptions", "essayAnswer", "updatedAt")
             VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
             ON CONFLICT ("attemptId", "questionId") DO UPDATE
             SET "selectedOptions" = EXCLUDED."selectedOptions",
                 "essayAnswer" = EXCLUDED."essayAnswer",
                 "updatedAt" = CURRENT_TIMESTAMP
             RETURNING *`,
            [attemptId, questionId, JSON.stringify(selectedOptions || []), essayAnswer || null]
        );
        return res.rows[0];
    }

    async getStudentAnswers(attemptId) {
        const res = await db.query(
            `SELECT * FROM student_answers WHERE "attemptId" = $1`,
            [attemptId]
        );
        return res.rows;
    }

    async recordTabSwitch(attemptId) {
        const res = await db.query(
            `UPDATE exam_attempts 
             SET "tabSwitchCount" = "tabSwitchCount" + 1 
             WHERE "attemptId" = $1 
             RETURNING "tabSwitchCount"`,
            [attemptId]
        );
        return res.rows[0];
    }

    async submitAttempt(attemptId, { score, status }) {
        const res = await db.query(
            `UPDATE exam_attempts 
             SET "score" = $1, "status" = $2, "submittedAt" = CURRENT_TIMESTAMP
             WHERE "attemptId" = $3
             RETURNING *`,
            [score, status, attemptId]
        );
        return res.rows[0];
    }

    async getAttemptsByExamId(examId) {
        const res = await db.query(
            `SELECT ea.*, u."fullName", u."email", u."avatarUrl", st."studentCode", st."className"
             FROM exam_attempts ea
             INNER JOIN students st ON ea."studentId" = st."studentId"
             INNER JOIN users u ON st."userId" = u."userId"
             WHERE ea."examId" = $1
             ORDER BY ea."submittedAt" DESC NULLS LAST`,
            [examId]
        );
        return res.rows;
    }

    async gradeEssayAnswer(attemptId, questionId, score) {
        const res = await db.query(
            `UPDATE student_answers 
             SET "score" = $1, "updatedAt" = CURRENT_TIMESTAMP
             WHERE "attemptId" = $2 AND "questionId" = $3
             RETURNING *`,
            [score, attemptId, questionId]
        );
        return res.rows[0];
    }

    async recalculateAttemptTotalScore(attemptId) {
        const res = await db.query(
            `SELECT COALESCE(SUM("score"), 0)::numeric(5, 2) AS "total"
             FROM student_answers
             WHERE "attemptId" = $1`,
            [attemptId]
        );
        const total = res.rows[0].total;
        await db.query(`UPDATE exam_attempts SET "score" = $1, "status" = 'GRADED' WHERE "attemptId" = $2`, [total, attemptId]);
        return total;
    }
}

module.exports = new ExamRepository();
