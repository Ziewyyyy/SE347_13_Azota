const db = require('../../config/database');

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
            const res = await db.query(
                `SELECT e.*, 
                        COUNT(ea."attemptId")::int AS "myAttemptsCount",
                        MAX(ea."score") AS "myHighestScore"
                 FROM exams e
                 LEFT JOIN exam_attempts ea ON e."examId" = ea."examId" AND ea."studentId" = $2
                 WHERE e."classId" = $1 AND e."status" IN ('PUBLISHED', 'CLOSED')
                 GROUP BY e."examId"
                 ORDER BY e."startTime" ASC`,
                [classId, studentId]
            );
            return res.rows;
        } else {
            const res = await db.query(
                `SELECT e.*,
                        COUNT(DISTINCT ea."studentId")::int AS "participatedStudents",
                        COUNT(DISTINCT eq."questionId")::int AS "questionCount"
                 FROM exams e
                 LEFT JOIN exam_attempts ea ON e."examId" = ea."examId"
                 LEFT JOIN exam_questions eq ON e."examId" = eq."examId"
                 WHERE e."classId" = $1 AND e."status" != 'ARCHIVED'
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
             WHERE eq."examId" = $1
             ORDER BY eq."orderIndex" ASC`,
            [examId]
        );
        const questions = qRes.rows;

        for (const question of questions) {
            const optQuery = includeCorrectAnswers
                ? `SELECT "optionId", "content", "isCorrect", "optionOrder" AS "orderIndex" FROM question_options WHERE "questionId" = $1 ORDER BY "optionOrder" ASC`
                : `SELECT "optionId", "content", "optionOrder" AS "orderIndex" FROM question_options WHERE "questionId" = $1 ORDER BY "optionOrder" ASC`;
            const optRes = await db.query(optQuery, [question.questionId]);
            question.options = optRes.rows;
        }

        return questions;
    }

    async findQuestionsByIds(questionIds) {
        const res = await db.query(
            `SELECT "questionId", "teacherId", "subjectId", "status", "type"
             FROM questions
             WHERE "questionId" = ANY($1::varchar[])`,
            [questionIds]
        );
        return res.rows;
    }

    async countAllAttemptsByExamId(examId) {
        const res = await db.query(
            `SELECT COUNT(*)::int AS count FROM exam_attempts WHERE "examId" = $1`,
            [examId]
        );
        return res.rows[0].count;
    }

    async updateStatus(examId, status) {
        const res = await db.query(
            `UPDATE exams SET "status" = $1, "updatedAt" = CURRENT_TIMESTAMP WHERE "examId" = $2 RETURNING *`,
            [status, examId]
        );
        return res.rows[0];
    }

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

    async findOrCreateActiveAttempt({ examId, studentId, maxAttempts }) {
        const client = await db.pool.connect();
        try {
            await client.query('BEGIN');
            await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`${examId}:${studentId}`]);

            const activeRes = await client.query(
                `SELECT * FROM exam_attempts
                 WHERE "examId" = $1 AND "studentId" = $2 AND "status" = 'IN_PROGRESS'
                 ORDER BY "startedAt" DESC
                 LIMIT 1`,
                [examId, studentId]
            );
            if (activeRes.rows[0]) {
                await client.query('COMMIT');
                return { attempt: activeRes.rows[0], created: false };
            }

            const countRes = await client.query(
                `SELECT COUNT(*)::int AS count FROM exam_attempts WHERE "examId" = $1 AND "studentId" = $2`,
                [examId, studentId]
            );
            if (countRes.rows[0].count >= maxAttempts) {
                await client.query('ROLLBACK');
                const error = new Error(`Bạn đã sử dụng hết số lượt làm bài cho phép (${maxAttempts} lượt)`);
                error.statusCode = 403;
                throw error;
            }

            const createdRes = await client.query(
                `INSERT INTO exam_attempts ("examId", "studentId", "status", "startedAt")
                 VALUES ($1, $2, 'IN_PROGRESS', CURRENT_TIMESTAMP)
                 RETURNING *`,
                [examId, studentId]
            );
            await client.query('COMMIT');
            return { attempt: createdRes.rows[0], created: true };
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async findExpiredInProgressAttempts({ examId, attemptId, graceSeconds = 0 } = {}) {
        const conditions = [
            `ea."status" = 'IN_PROGRESS'`,
            `LEAST(ea."startedAt" + (e."durationMinutes" * INTERVAL '1 minute'), e."endTime") + ($1 * INTERVAL '1 second') <= CURRENT_TIMESTAMP`
        ];
        const params = [graceSeconds];
        let index = 2;

        if (examId) {
            conditions.push(`ea."examId" = $${index++}`);
            params.push(examId);
        }
        if (attemptId) {
            conditions.push(`ea."attemptId" = $${index++}`);
            params.push(attemptId);
        }

        const res = await db.query(
            `SELECT ea."attemptId"
             FROM exam_attempts ea
             INNER JOIN exams e ON ea."examId" = e."examId"
             WHERE ${conditions.join(' AND ')}`,
            params
        );
        return res.rows.map(r => r.attemptId);
    }

    async runAttemptTransaction(attemptId, handler) {
        const client = await db.pool.connect();
        try {
            await client.query('BEGIN');
            const lockRes = await client.query(
                `SELECT ea.*, e."durationMinutes", e."totalScore", e."resultMode", e."title" AS "examTitle",
                        e."endTime" AS "examEndTime", e."teacherId", e."classId", e."status" AS "examStatus"
                 FROM exam_attempts ea
                 INNER JOIN exams e ON ea."examId" = e."examId"
                 WHERE ea."attemptId" = $1
                 FOR UPDATE OF ea`,
                [attemptId]
            );
            const attempt = lockRes.rows[0] || null;
            const result = await handler(attempt, client);
            await client.query('COMMIT');
            return result;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async getStudentAttemptsByExamId(examId, studentId) {
        const res = await db.query(
            `SELECT *
             FROM exam_attempts
             WHERE "examId" = $1 AND "studentId" = $2
             ORDER BY "startedAt" DESC`,
            [examId, studentId]
        );
        return res.rows;
    }

    async findAttemptById(attemptId) {
        const res = await db.query(
            `SELECT ea.*, e."durationMinutes", e."totalScore", e."resultMode", e."title" AS "examTitle",
                    e."endTime" AS "examEndTime", e."teacherId", e."classId", e."status" AS "examStatus",
                    u."fullName" AS "studentName", u."email" AS "studentEmail", st."studentCode"
             FROM exam_attempts ea
             INNER JOIN exams e ON ea."examId" = e."examId"
             INNER JOIN students st ON ea."studentId" = st."studentId"
             INNER JOIN users u ON st."userId" = u."userId"
             WHERE ea."attemptId" = $1`,
            [attemptId]
        );
        return res.rows[0];
    }

    async saveStudentAnswer({ attemptId, questionId, selectedOptions = [], essayAnswer }) {
        const client = await db.pool.connect();
        try {
            await client.query('BEGIN');

            const answerRes = await client.query(
                `INSERT INTO student_answers ("attemptId", "questionId", "answerContent", "updatedAt")
                 VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
                 ON CONFLICT ("attemptId", "questionId") DO UPDATE
                 SET "answerContent" = EXCLUDED."answerContent",
                     "updatedAt" = CURRENT_TIMESTAMP
                 RETURNING *`,
                [attemptId, questionId, essayAnswer || null]
            );
            const answer = answerRes.rows[0];

            await client.query(`DELETE FROM student_answer_options WHERE "answerId" = $1`, [answer.answerId]);
            const validOptions = Array.isArray(selectedOptions) ? selectedOptions : [];
            for (const optionId of validOptions) {
                await client.query(
                    `INSERT INTO student_answer_options ("answerId", "optionId")
                     VALUES ($1, $2)
                     ON CONFLICT DO NOTHING`,
                    [answer.answerId, optionId]
                );
            }

            await client.query('COMMIT');
            return {
                ...answer,
                essayAnswer: answer.answerContent,
                selectedOptions: validOptions
            };
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async getStudentAnswers(attemptId) {
        const res = await db.query(
            `SELECT sa."answerId", sa."attemptId", sa."questionId",
                    sa."answerContent" AS "essayAnswer", sa."score", sa."isCorrect", sa."updatedAt",
                    COALESCE(
                        ARRAY_AGG(sao."optionId") FILTER (WHERE sao."optionId" IS NOT NULL),
                        '{}'
                    ) AS "selectedOptions"
             FROM student_answers sa
             LEFT JOIN student_answer_options sao ON sa."answerId" = sao."answerId"
             WHERE sa."attemptId" = $1
             GROUP BY sa."answerId"`,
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

    async submitAttempt(attemptId, { score, status }, client = db) {
        const res = await client.query(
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
            `SELECT ea.*, u."fullName", u."email", u."avatarUrl", st."studentCode", st."faculty", st."major"
             FROM exam_attempts ea
             INNER JOIN students st ON ea."studentId" = st."studentId"
             INNER JOIN users u ON st."userId" = u."userId"
             WHERE ea."examId" = $1
             ORDER BY ea."submittedAt" DESC NULLS LAST`,
            [examId]
        );
        return res.rows;
    }

    async gradeObjectiveAnswer(attemptId, questionId, score, isCorrect, client = db) {
        const res = await client.query(
            `UPDATE student_answers 
             SET "score" = $1, "isCorrect" = $2, "updatedAt" = CURRENT_TIMESTAMP
             WHERE "attemptId" = $3 AND "questionId" = $4
             RETURNING *`,
            [score, isCorrect, attemptId, questionId]
        );
        return res.rows[0];
    }

    async gradeEssayAndRecalculate(attemptId, questionId, score) {
        return db.transaction(async client => {
            // Serialize grading of different questions in the same attempt.
            await client.query('SELECT 1 FROM exam_attempts WHERE "attemptId" = $1 FOR UPDATE', [attemptId]);
            await client.query(`INSERT INTO student_answers ("attemptId", "questionId", "score")
                VALUES ($1, $2, $3) ON CONFLICT ("attemptId", "questionId") DO UPDATE
                SET "score" = EXCLUDED."score", "updatedAt" = CURRENT_TIMESTAMP`, [attemptId, questionId, score]);
            const res = await client.query(
                `SELECT LEAST(COALESCE(SUM(sa."score"), 0), e."totalScore")::numeric(5, 2) AS "total"
                 FROM exam_attempts ea JOIN exams e ON e."examId" = ea."examId"
                 LEFT JOIN student_answers sa ON sa."attemptId" = ea."attemptId"
                 WHERE ea."attemptId" = $1 GROUP BY e."totalScore"`, [attemptId]);
            const total = res.rows[0].total;
            const pending = await client.query(`SELECT 1 FROM exam_questions eq
                JOIN questions q ON q."questionId" = eq."questionId"
                JOIN exam_attempts ea ON ea."examId" = eq."examId"
                LEFT JOIN student_answers sa ON sa."attemptId" = ea."attemptId" AND sa."questionId" = q."questionId"
                WHERE ea."attemptId" = $1 AND q."type" = 'ESSAY' AND sa."score" IS NULL LIMIT 1`, [attemptId]);
            await client.query(`UPDATE exam_attempts SET "score" = $1, "status" = $2 WHERE "attemptId" = $3`,
                [total, pending.rowCount ? 'SUBMITTED' : 'GRADED', attemptId]);
            return total;
        });
    }
    async updateExam(examId, updateFields) {
        const fields = [];
        const values = [];
        let index = 1;

        if (updateFields.title) {
            fields.push(`"title" = $${index++}`);
            values.push(updateFields.title.trim());
        }
        if (updateFields.description !== undefined) {
            fields.push(`"description" = $${index++}`);
            values.push(updateFields.description ? updateFields.description.trim() : null);
        }
        if (updateFields.startTime) {
            fields.push(`"startTime" = $${index++}`);
            values.push(updateFields.startTime);
        }
        if (updateFields.endTime) {
            fields.push(`"endTime" = $${index++}`);
            values.push(updateFields.endTime);
        }
        if (updateFields.durationMinutes !== undefined) {
            fields.push(`"durationMinutes" = $${index++}`);
            values.push(updateFields.durationMinutes);
        }
        if (updateFields.maxAttempts !== undefined) {
            fields.push(`"maxAttempts" = $${index++}`);
            values.push(updateFields.maxAttempts);
        }
        if (updateFields.shuffleQuestions !== undefined) {
            fields.push(`"shuffleQuestions" = $${index++}`);
            values.push(updateFields.shuffleQuestions);
        }
        if (updateFields.shuffleAnswers !== undefined) {
            fields.push(`"shuffleAnswers" = $${index++}`);
            values.push(updateFields.shuffleAnswers);
        }
        if (updateFields.resultMode) {
            fields.push(`"resultMode" = $${index++}`);
            values.push(updateFields.resultMode);
        }
        if (updateFields.totalScore !== undefined) {
            fields.push(`"totalScore" = $${index++}`);
            values.push(updateFields.totalScore);
        }

        fields.push(`"updatedAt" = CURRENT_TIMESTAMP`);
        values.push(examId);

        const res = await db.query(
            `UPDATE exams SET ${fields.join(', ')} WHERE "examId" = $${index} RETURNING *`,
            values
        );
        return res.rows[0];
    }
    //soft delete
    async deleteExam(examId) {
        const res = await db.query(
            `UPDATE exams SET "status" = 'ARCHIVED', "updatedAt" = CURRENT_TIMESTAMP WHERE "examId" = $1 RETURNING *`,
            [examId]
        );
        return res.rows[0];
    }
}

module.exports = new ExamRepository();
