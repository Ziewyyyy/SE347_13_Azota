const db = require('../../config/database');

class UserRespository {
    async findByEmail(email) {
        const res = await db.query(
            'SELECT * FROM users WHERE LOWER("email") = LOWER($1)',
            [email.trim()]
        );
        return res.rows[0];
    }

    async findById(userId) {
        const res = await db.query(
            'SELECT * FROM users WHERE "userId" = $1',
            [userId]
        );
        return res.rows[0];
    }

    async findByCode(code, role) {
        if (!code) return null;
        const trimmed = code.trim();
        if (role === 'STUDENT') {
            const res = await db.query(
                'SELECT * FROM students WHERE "studentCode" = $1',
                [trimmed]
            );
            return res.rows[0];
        } else if (role === 'TEACHER') {
            const res = await db.query(
                'SELECT * FROM teachers WHERE "teacherCode" = $1',
                [trimmed]
            );
            return res.rows[0];
        }
        return null;
    }

    async findByIdentifier(identifier) {
        const trimmed = identifier.trim();
        if (trimmed.includes('@')) {
            const res = await db.query(
                `SELECT u.*, s."studentCode", t."teacherCode"
                 FROM users u
                 LEFT JOIN students s ON u."userId" = s."userId"
                 LEFT JOIN teachers t ON u."userId" = t."userId"
                 WHERE LOWER(u."email") = LOWER($1)`,
                [trimmed]
            );
            return res.rows;
        } else {
            const res = await db.query(
                `SELECT u.*, s."studentCode", t."teacherCode"
                 FROM users u
                 LEFT JOIN students s ON u."userId" = s."userId"
                 LEFT JOIN teachers t ON u."userId" = t."userId"
                 WHERE s."studentCode" = $1 OR t."teacherCode" = $1`,
                [trimmed]
            );
            return res.rows;
        }
    }

    async registerUserWithProfile({ email, passwordHash, fullName, role, code }) {
        const client = await db.pool.connect();
        try {
            await client.query('BEGIN');

            const userRes = await client.query(
                `INSERT INTO users ("email", "passwordHash", "fullName", "role")
                 VALUES ($1, $2, $3, $4)
                 RETURNING "userId", "email", "fullName", "role", "status", "createdAt"`,
                [email.trim(), passwordHash, fullName.trim(), role]
            );
            const user = userRes.rows[0];

            if (role === 'STUDENT') {
                await client.query(
                    `INSERT INTO students ("userId", "studentCode") VALUES ($1, $2)`,
                    [user.userId, code ? code.trim() : null]
                );
            } else if (role === 'TEACHER') {
                await client.query(
                    `INSERT INTO teachers ("userId", "teacherCode") VALUES ($1, $2)`,
                    [user.userId, code ? code.trim() : null]
                );
            }

            await client.query('COMMIT');
            return user;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async updatePassword(userId, newPasswordHash) {
        await db.query(
            'UPDATE users SET "passwordHash" = $1, "updatedAt" = CURRENT_TIMESTAMP WHERE "userId" = $2',
            [newPasswordHash, userId]
        );
    }

    async updateProfile(userId, { fullName, avatarUrl }) {
        const fields = [];
        const values = [];
        let index = 1;

        if (fullName) {
            fields.push(`"fullName" = $${index++}`);
            values.push(fullName);
        }
        if (avatarUrl) {
            fields.push(`"avatarUrl" = $${index++}`);
            values.push(avatarUrl);
        }

        fields.push(`"updatedAt" = CURRENT_TIMESTAMP`);
        values.push(userId);

        const res = await db.query(
            `UPDATE users SET ${fields.join(', ')} WHERE "userId" = $${index}
             RETURNING "userId", "email", "fullName", "avatarUrl", "role", "status", "updatedAt"`,
            values
        );
        return res.rows[0];
    }

    async getUserProfile(userId) {
        const res = await db.query(
            `SELECT u."userId", u."email", u."fullName", u."avatarUrl", u."role", u."status", u."createdAt",
                    s."studentCode", s."faculty" AS "studentFaculty", s."major",
                    t."teacherCode", t."faculty" AS "teacherFaculty", t."department"
             FROM users u
             LEFT JOIN students s ON u."userId" = s."userId"
             LEFT JOIN teachers t ON u."userId" = t."userId"
             WHERE u."userId" = $1`,
            [userId]
        );
        return res.rows[0];
    }
    async findStudentByUserId(userId) {
        const res = await db.query(
            `SELECT * FROM students WHERE "userId" = $1`,
            [userId]
        );
        return res.rows[0];
    }
    async findTeacherByUserId(userId) {
        const res = await db.query(
            `SELECT * FROM teachers WHERE "userId" = $1`,
            [userId]
        );
        return res.rows[0];
    }
    
    async findAllUsers({ limit = 20, offset = 0, search, role, status } = {}) {
        let baseQuery = `
            SELECT u."userId", u."email", u."fullName", u."avatarUrl", u."role", u."status", u."createdAt",
                   s."studentCode", t."teacherCode"
            FROM users u
            LEFT JOIN students s ON u."userId" = s."userId"
            LEFT JOIN teachers t ON u."userId" = t."userId"
            WHERE 1=1
        `;

        const conditions = [];
        const params = [];
        let index = 1;

        if (role) {
            conditions.push(`u."role" = $${index++}`);
            params.push(role);
        }

        if (status) {
            conditions.push(`u."status" = $${index++}`);
            params.push(status);
        }

        if (search) {
            conditions.push(`(u."fullName" ILIKE $${index} OR u."email" ILIKE $${index} OR s."studentCode" ILIKE $${index} OR t."teacherCode" ILIKE $${index})`);
            params.push(`%${search.trim()}%`);
            index++;
        }

        if (conditions.length > 0) {
            baseQuery += ' AND ' + conditions.join(' AND ');
        }

        const countQuery = `SELECT COUNT(*)::int AS "total" FROM (${baseQuery}) AS count_table`;
        const countRes = await db.query(countQuery, params);
        const total = countRes.rows[0].total;

        baseQuery += ` ORDER BY u."createdAt" DESC LIMIT $${index++} OFFSET $${index++}`;
        params.push(limit, offset);

        const dataRes = await db.query(baseQuery, params);

        return {
            total,
            users: dataRes.rows
        };
    }

    async updateUserStatus(userId, status) {
        const res = await db.query(
            `UPDATE users 
             SET "status" = $1, "updatedAt" = CURRENT_TIMESTAMP 
             WHERE "userId" = $2 
             RETURNING "userId", "email", "fullName", "role", "status", "updatedAt"`,
            [status, userId]
        );
        return res.rows[0];
    }
}

module.exports = new UserRespository();
