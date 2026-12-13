const db = require('../../config/database');

class QuestionRepository {

    async createQuestionWithOptions({ teacherId, subjectId, type, content, difficulty, defaultScore, options = [] }) {
        const client = await db.pool.connect();
        try {
            await client.query('BEGIN');

            const questionRes = await client.query(
                `INSERT INTO questions ("teacherId", "subjectId", "type", "content", "difficulty", "defaultScore")
                 VALUES ($1, $2, $3, $4, $5, $6)
                 RETURNING *`,
                [teacherId, subjectId, type, content.trim(), difficulty || 'MEDIUM', defaultScore || 1.00]
            );
            const question = questionRes.rows[0];

            const createdOptions = [];
            if (options && options.length > 0) {
                for (let i = 0; i < options.length; i++) {
                    const opt = options[i];
                    const optionOrder = opt.orderIndex !== undefined
                        ? opt.orderIndex
                        : (opt.optionOrder !== undefined ? opt.optionOrder : i);
                    const optRes = await client.query(
                        `INSERT INTO question_options ("questionId", "content", "isCorrect", "optionOrder")
                         VALUES ($1, $2, $3, $4)
                         RETURNING *`,
                        [question.questionId, opt.content.trim(), Boolean(opt.isCorrect), optionOrder]
                    );
                    createdOptions.push(optRes.rows[0]);
                }
            }

            await client.query('COMMIT');
            return {
                ...question,
                options: createdOptions
            };
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async findAll({ subjectId, teacherId, type, difficulty, search, limit = 20, offset = 0 } = {}) {
        let query = `
            SELECT q.*, s."subjectName", s."subjectCode", u."fullName" AS "teacherName",
                   COUNT(qo."optionId")::int AS "optionCount"
            FROM questions q
            INNER JOIN subjects s ON q."subjectId" = s."subjectId"
            INNER JOIN teachers t ON q."teacherId" = t."teacherId"
            INNER JOIN users u ON t."userId" = u."userId"
            LEFT JOIN question_options qo ON q."questionId" = qo."questionId"
            WHERE q."status" = 'ACTIVE'
        `;

        const conditions = [];
        const params = [];
        let index = 1;

        if (subjectId) {
            conditions.push(`q."subjectId" = $${index++}`);
            params.push(subjectId);
        }

        if (teacherId) {
            conditions.push(`q."teacherId" = $${index++}`);
            params.push(teacherId);
        }

        if (type) {
            conditions.push(`q."type" = $${index++}`);
            params.push(type);
        }

        if (difficulty) {
            conditions.push(`q."difficulty" = $${index++}`);
            params.push(difficulty);
        }

        if (search) {
            conditions.push(`q."content" ILIKE $${index++}`);
            params.push(`%${search.trim()}%`);
        }

        if (conditions.length > 0) {
            query += ' AND ' + conditions.join(' AND ');
        }

        query += ` GROUP BY q."questionId", s."subjectName", s."subjectCode", u."fullName"
                   ORDER BY q."createdAt" DESC
                   LIMIT $${index++} OFFSET $${index++}`;

        params.push(limit, offset);

        const res = await db.query(query, params);
        return res.rows;
    }

    async countAll({ subjectId, teacherId, type, difficulty, search } = {}) {
        let query = `
            SELECT COUNT(*)::int AS total
            FROM questions q
            WHERE q."status" = 'ACTIVE'
        `;
        const conditions = [];
        const params = [];
        let index = 1;

        if (subjectId) {
            conditions.push(`q."subjectId" = $${index++}`);
            params.push(subjectId);
        }
        if (teacherId) {
            conditions.push(`q."teacherId" = $${index++}`);
            params.push(teacherId);
        }
        if (type) {
            conditions.push(`q."type" = $${index++}`);
            params.push(type);
        }
        if (difficulty) {
            conditions.push(`q."difficulty" = $${index++}`);
            params.push(difficulty);
        }
        if (search) {
            conditions.push(`q."content" ILIKE $${index++}`);
            params.push(`%${search.trim()}%`);
        }

        if (conditions.length > 0) {
            query += ' AND ' + conditions.join(' AND ');
        }

        const res = await db.query(query, params);
        return res.rows[0].total;
    }

    async findSubjectById(subjectId) {
        const res = await db.query(`SELECT * FROM subjects WHERE "subjectId" = $1`, [subjectId]);
        return res.rows[0];
    }

    async isUsedInExamAttempts(questionId) {
        const res = await db.query(
            `SELECT 1
             FROM exam_questions eq
             INNER JOIN exam_attempts ea ON ea."examId" = eq."examId"
             WHERE eq."questionId" = $1
             LIMIT 1`,
            [questionId]
        );
        return res.rowCount > 0;
    }

    async findById(questionId) {
        const questionRes = await db.query(
            `SELECT q.*, s."subjectName", s."subjectCode", u."fullName" AS "teacherName"
             FROM questions q
             INNER JOIN subjects s ON q."subjectId" = s."subjectId"
             INNER JOIN teachers t ON q."teacherId" = t."teacherId"
             INNER JOIN users u ON t."userId" = u."userId"
             WHERE q."questionId" = $1`,
            [questionId]
        );

        if (!questionRes.rows[0]) return null;
        const question = questionRes.rows[0];

        const optionsRes = await db.query(
            `SELECT * FROM question_options WHERE "questionId" = $1 ORDER BY "optionOrder" ASC`,
            [questionId]
        );

        return {
            ...question,
            options: optionsRes.rows
        };
    }

    async update(questionId, data, options) {
        const client = await db.pool.connect();
        try {
            await client.query('BEGIN');

            const fields = [];
            const values = [];
            let index = 1;

            if (data.content !== undefined) {
                fields.push(`"content" = $${index++}`);
                values.push(data.content.trim());
            }
            if (data.difficulty !== undefined) {
                fields.push(`"difficulty" = $${index++}`);
                values.push(data.difficulty);
            }
            if (data.defaultScore !== undefined) {
                fields.push(`"defaultScore" = $${index++}`);
                values.push(data.defaultScore);
            }
            if (data.type !== undefined) {
                fields.push(`"type" = $${index++}`);
                values.push(data.type);
            }

            fields.push(`"updatedAt" = CURRENT_TIMESTAMP`);
            values.push(questionId);

            let updatedQuestion;
            if (fields.length > 1) {
                const res = await client.query(
                    `UPDATE questions SET ${fields.join(', ')} WHERE "questionId" = $${index} RETURNING *`,
                    values
                );
                updatedQuestion = res.rows[0];
            } else {
                const res = await client.query('SELECT * FROM questions WHERE "questionId" = $1', [questionId]);
                updatedQuestion = res.rows[0];
            }

            if (options && Array.isArray(options)) {
                await client.query(`DELETE FROM question_options WHERE "questionId" = $1`, [questionId]);
                const createdOptions = [];
                for (let i = 0; i < options.length; i++) {
                    const opt = options[i];
                    const optionOrder = opt.orderIndex !== undefined
                        ? opt.orderIndex
                        : (opt.optionOrder !== undefined ? opt.optionOrder : i);
                    const optRes = await client.query(
                        `INSERT INTO question_options ("questionId", "content", "isCorrect", "optionOrder")
                         VALUES ($1, $2, $3, $4)
                         RETURNING *`,
                        [questionId, opt.content.trim(), Boolean(opt.isCorrect), optionOrder]
                    );
                    createdOptions.push(optRes.rows[0]);
                }
                updatedQuestion.options = createdOptions;
            }

            await client.query('COMMIT');
            return updatedQuestion;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async softDelete(questionId) {
        const res = await db.query(
            `UPDATE questions SET "status" = 'INACTIVE', "updatedAt" = CURRENT_TIMESTAMP WHERE "questionId" = $1 RETURNING *`,
            [questionId]
        );
        return res.rows[0];
    }

    async findTeacherByUserId(userId) {
        const res = await db.query(`SELECT * FROM teachers WHERE "userId" = $1`, [userId]);
        return res.rows[0];
    }
}

module.exports = new QuestionRepository();
