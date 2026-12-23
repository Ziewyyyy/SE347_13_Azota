const db = require('../../config/database');

class ClassRepository {
    async findAll({ teacherId, studentId, subjectId, search, status } = {}) {
        let query = `
            SELECT c."classId", c."classCode", c."className", c."semester", c."academicYear",
                   c."inviteCode", c."status", c."createdAt", c."updatedAt",
                   s."subjectId", s."subjectCode", s."subjectName",
                   t."teacherId", t."teacherCode", u."fullName" AS "teacherName",
                   COUNT(cm."studentId")::int AS "studentCount"
            FROM classes c
            INNER JOIN subjects s ON c."subjectId" = s."subjectId"
            INNER JOIN teachers t ON c."teacherId" = t."teacherId"
            INNER JOIN users u ON t."userId" = u."userId"
            LEFT JOIN class_members cm ON c."classId" = cm."classId" AND cm."status" = 'ACTIVE'
        `;

        const conditions = [];
        const params = [];
        let index = 1;

        //sinh vien chi thay cac lop ACTIVE ma minh tham gia
        if (studentId) {
            conditions.push(`EXISTS (
                SELECT 1 FROM class_members cm_check 
                WHERE cm_check."classId" = c."classId" 
                  AND cm_check."studentId" = $${index++} 
                  AND cm_check."status" = 'ACTIVE'
            )`);
            params.push(studentId);
        }

        if (teacherId) {
            conditions.push(`c."teacherId" = $${index++}`);
            params.push(teacherId);
        }

        if (subjectId) {
            conditions.push(`c."subjectId" = $${index++}`);
            params.push(subjectId);
        }

        if (status) {
            conditions.push(`c."status" = $${index++}`);
            params.push(status);
        }

        if (search) {
            conditions.push(`(c."classCode" ILIKE $${index} OR c."className" ILIKE $${index})`);
            params.push(`%${search.trim()}%`);
            index++;
        }

        if (conditions.length > 0) {
            query += ' WHERE ' + conditions.join(' AND ');
        }

        query += ` GROUP BY c."classId", s."subjectId", t."teacherId", u."userId" ORDER BY c."createdAt" DESC`;

        const res = await db.query(query, params);
        return res.rows;
    }

    async findById(classId) {
        const res = await db.query(
            `SELECT c."classId", c."classCode", c."className", c."semester", c."academicYear",
                    c."inviteCode", c."status", c."createdAt", c."updatedAt",
                    s."subjectId", s."subjectCode", s."subjectName",
                    t."teacherId", t."teacherCode", u."fullName" AS "teacherName", u."email" AS "teacherEmail",
                    COUNT(DISTINCT cm."studentId")::int AS "studentCount"
             FROM classes c
             INNER JOIN subjects s ON c."subjectId" = s."subjectId"
             INNER JOIN teachers t ON c."teacherId" = t."teacherId"
             INNER JOIN users u ON t."userId" = u."userId"
             LEFT JOIN class_members cm ON c."classId" = cm."classId" AND cm."status" = 'ACTIVE'
             WHERE c."classId" = $1 OR c."classCode" = $1
             GROUP BY c."classId", s."subjectId", t."teacherId", u."userId"`,
            [classId]
        );
        return res.rows[0];
    }

    async findByCode(classCode) {
        const res = await db.query(
            `SELECT * FROM classes WHERE LOWER("classCode") = LOWER($1)`,
            [classCode.trim()]
        );
        return res.rows[0];
    }

    async findByInviteCode(inviteCode, client = db, lock = false) {
        const res = await client.query(
            `SELECT * FROM classes WHERE UPPER("inviteCode") = UPPER($1)${lock ? ' FOR SHARE' : ''}`,
            [inviteCode.trim()]
        );
        return res.rows[0];
    }

    async lockClass(identifier, client, forUpdate = false) {
        const { rows: [classRoom] } = await client.query(
            `SELECT * FROM classes WHERE "classId" = $1 OR "classCode" = $1
             ORDER BY ("classId" = $1) DESC LIMIT 1 FOR ${forUpdate ? 'NO KEY UPDATE' : 'SHARE'}`,
            [identifier]
        );
        return classRoom;
    }

    async create({ classCode, className, subjectId, teacherId, semester, academicYear, inviteCode }) {
        const res = await db.query(
            `INSERT INTO classes ("classCode", "className", "subjectId", "teacherId", "semester", "academicYear", "inviteCode")
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING *`,
            [classCode.trim().toUpperCase(), className.trim(), subjectId, teacherId, semester || 'HK1', academicYear || new Date().getFullYear(), inviteCode]
        );
        return res.rows[0];
    }

    async update(classId, data, client = db) {
        const fields = [];
        const values = [];
        let index = 1;

        if (data.className !== undefined) {
            fields.push(`"className" = $${index++}`);
            values.push(data.className.trim());
        }
        if (data.teacherId !== undefined) {
            fields.push(`"teacherId" = $${index++}`);
            values.push(data.teacherId);
        }
        if (data.semester !== undefined) {
            fields.push(`"semester" = $${index++}`);
            values.push(data.semester);
        }
        if (data.academicYear !== undefined) {
            fields.push(`"academicYear" = $${index++}`);
            values.push(data.academicYear);
        }
        if (data.status !== undefined) {
            fields.push(`"status" = $${index++}`);
            values.push(data.status);
        }

        fields.push(`"updatedAt" = CURRENT_TIMESTAMP`);
        values.push(classId);

        const res = await client.query(
            `UPDATE classes SET ${fields.join(', ')} WHERE "classId" = $${index} RETURNING *`,
            values
        );
        return res.rows[0];
    }

    // Lay danh sach sinh vien trong lop hoc
    async getStudentsByClassId(classId) {
        const res = await db.query(
            `SELECT s."studentId", s."studentCode", s."faculty", s."major",
                    u."userId", u."fullName", u."email", u."avatarUrl",
                    cm."joinedAt", cm."status"
             FROM class_members cm
             INNER JOIN students s ON cm."studentId" = s."studentId"
             INNER JOIN users u ON s."userId" = u."userId"
             WHERE cm."classId" = $1 AND cm."status" = 'ACTIVE'
             ORDER BY s."studentCode" ASC, u."fullName" ASC`,
            [classId]
        );
        return res.rows;
    }

    async findMember(classId, studentId) {
        const res = await db.query(
            `SELECT * FROM class_members WHERE "classId" = $1 AND "studentId" = $2`,
            [classId, studentId]
        );
        return res.rows[0];
    }

    async addStudentToClass(classId, studentId, { client = db, allowRemoved = true } = {}) {
        const res = await client.query(
            `INSERT INTO class_members ("classId", "studentId", "status")
             VALUES ($1, $2, 'ACTIVE')
             ON CONFLICT ("classId", "studentId") DO UPDATE SET "status" = 'ACTIVE'
             WHERE class_members."status" = 'LEFT' OR ($3 AND class_members."status" = 'REMOVED')
             RETURNING *`,
            [classId, studentId, allowRemoved]
        );
        return res.rows[0];
    }

    async updateMemberStatus(classId, studentId, status, client = db) {
        const res = await client.query(
            `UPDATE class_members SET "status" = $1 WHERE "classId" = $2 AND "studentId" = $3
             AND "status" = 'ACTIVE' RETURNING *`,
            [status, classId, studentId]
        );
        return res.rows[0];
    }

    // Tìm profile student qua userId
    async findStudentByUserId(userId) {
        const res = await db.query(
            `SELECT * FROM students WHERE "userId" = $1`,
            [userId]
        );
        return res.rows[0];
    }

    // Tìm student qua studentId hoặc studentCode
    async findStudentByIdOrCode(identifier, client = db) {
        const res = await client.query(
            `SELECT * FROM students WHERE "studentId" = $1 OR "studentCode" = $1`,
            [identifier.trim()]
        );
        return res.rows[0];
    }
}

module.exports = new ClassRepository();
