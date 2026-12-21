const db = require('../../config/database');

class SessionRespository {
    async createSession({ userId, refreshTokenHash, expiresAt, authVersion }) {
        const res = await db.query(
            `INSERT INTO user_sessions ("userId", "refreshTokenHash", "expiresAt")
             SELECT "userId", $2, $3 FROM users
             WHERE "userId" = $1 AND "status" = 'ACTIVE' AND "authVersion" = $4
             FOR SHARE
             RETURNING "sessionId"`,
            [userId, refreshTokenHash, expiresAt, authVersion]
        );
        return res.rows[0];
    }

    async findValidSession(tokenHash) {
        const res = await db.query(
            `SELECT u."userId", u."email", u."role", u."status", u."authVersion"
             FROM user_sessions s JOIN users u ON s."userId" = u."userId"
             WHERE s."refreshTokenHash" = $1 AND s."revokedAt" IS NULL AND s."expiresAt" > CURRENT_TIMESTAMP`,
            [tokenHash]
        );
        return res.rows[0];
    }

    async revokeSession(tokenHash) {
        await db.query(
            'UPDATE user_sessions SET "revokedAt" = CURRENT_TIMESTAMP WHERE "refreshTokenHash" = $1',
            [tokenHash]
        );
    }

    async revokeAllUserSessions(userId, client = db) {
        await client.query(
            'UPDATE user_sessions SET "revokedAt" = CURRENT_TIMESTAMP WHERE "userId" = $1 AND "revokedAt" IS NULL',
            [userId]
        );
    }
}

module.exports = new SessionRespository();
