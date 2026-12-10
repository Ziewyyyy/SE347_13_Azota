const db = require('../../config/database');

class SubjectRepository {
    async findAll({ teacherId, search, status } = {}) {
        let query = 'SELECT s."subjectId", s."subjectName", s."subjectCode", s."credits", s."description", s."status", s."createdAt" FROM subjects s';
        const conditions = [];
        const params = [];
        let index = 1;

        if (teacherId) {
            query += ' INNER JOIN teacher_subjects ts ON s."subjectId" = ts."subjectId"';
            conditions.push(`ts."teacherId" = $${index++}`);
            params.push(teacherId);
        }

        if (status) {
            conditions.push(`s."status" = $${index++}`);
            params.push(status);
        }

        if (search) {
            conditions.push(`(s."subjectName" ILIKE $${index} OR s."subjectCode" ILIKE $${index})`);
            params.push(`%${search}%`);
            index++;
        }

        if (conditions.length > 0) {
            query += ' WHERE ' + conditions.join(' AND ');
        }

        query += ' ORDER BY s."subjectName" ASC';

        const res = await db.query(query, params);
        return res.rows;
    }

    async findById(subjectId) {
        const res = await db.query('SELECT * FROM subjects WHERE "subjectId" = $1', [subjectId]);
        return res.rows[0];
    }

    async findByCode(subjectCode) {
        const res = await db.query('SELECT * FROM subjects WHERE "subjectCode" = $1', [subjectCode.trim().toUpperCase()]);
        return res.rows[0];
    }

    // Chỉ admin được tạo
    async create({ subjectCode, subjectName, credits, description }) {
        const res = await db.query(
            'INSERT INTO subjects ("subjectCode", "subjectName", "credits", "description") VALUES ($1, $2, $3, $4) RETURNING *',
            [subjectCode.trim().toUpperCase(), subjectName, credits || 3, description || null]
        );
        return res.rows[0];
    }

    async countClassesBySubject(subjectId) {
        const res = await db.query(
            'SELECT COUNT(*)::int AS count FROM classes WHERE "subjectId" = $1',
            [subjectId]
        );
        return parseInt(res.rows[0].count, 10);
    }

    async countQuestionsBySubject(subjectId) {
        const res = await db.query(
            'SELECT COUNT(*)::int AS count FROM questions WHERE "subjectId" = $1',
            [subjectId]
        );
        return parseInt(res.rows[0].count, 10);
    }

    async delete(subjectId) {
        const res = await db.query('DELETE FROM subjects WHERE "subjectId" = $1 RETURNING *', [subjectId]);
        return res.rows[0];
    }

    async update(subjectId, data) {
        const fields = [];
        const values = [];
        let index = 1;

        if (data.subjectName !== undefined) {
            fields.push(`"subjectName" = $${index++}`);
            values.push(data.subjectName);
        }
        if (data.credits !== undefined) {
            fields.push(`"credits" = $${index++}`);
            values.push(data.credits);
        }
        if (data.description !== undefined) {
            fields.push(`"description" = $${index++}`);
            values.push(data.description);
        }
        if (data.status !== undefined) {
            fields.push(`"status" = $${index++}`);
            values.push(data.status);
        }

        fields.push(`"updatedAt" = CURRENT_TIMESTAMP`);
        values.push(subjectId);

        const res = await db.query(
            `UPDATE subjects SET ${fields.join(', ')} WHERE "subjectId" = $${index} RETURNING *`,
            values
        );
        return res.rows[0];
    }
}

module.exports = new SubjectRepository();
