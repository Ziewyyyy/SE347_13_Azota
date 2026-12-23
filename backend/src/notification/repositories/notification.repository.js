const db = require('../../config/database');

class NotificationRepository {
    async create({ title, message, createdBy, recipientUserIds = [] }) {
        const client = await db.pool.connect();
        try {
            await client.query('BEGIN');
            const notifRes = await client.query(
                `INSERT INTO notifications ("title", "message", "createdBy")
                 VALUES ($1, $2, $3)
                 RETURNING *`,
                [title.trim(), message.trim(), createdBy]
            );
            const notification = notifRes.rows[0];
            for (const userId of recipientUserIds) {
                await client.query(
                    `INSERT INTO notification_recipients ("notificationId", "userId")
                     VALUES ($1, $2)
                     ON CONFLICT DO NOTHING`,
                    [notification.notificationId, userId]
                );
            }
            await client.query('COMMIT');
            return {
                ...notification,
                recipientCount: recipientUserIds.length
            };
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }
    async createForClassMembers(classId, { title, message }, currentUser) {
        const membersRes = await db.query(
            `SELECT s."userId"
             FROM class_members cm
             INNER JOIN students s ON cm."studentId" = s."studentId"
             WHERE cm."classId" = $1 AND cm."status" = 'ACTIVE'`,
            [classId]
        );
        const recipientUserIds = membersRes.rows.map(row => row.userId);
        return await this.create({
            title,
            message,
            createdBy: currentUser.userId,
            recipientUserIds
        });
    }
    async findByUserId(userId, limit = 30) {
        const res = await db.query(
            `SELECT n."notificationId", n."title", n."message", n."createdBy", n."createdAt",
                    u."fullName" AS "senderName",
                    nr."isRead", nr."readAt"
             FROM notification_recipients nr
             INNER JOIN notifications n ON nr."notificationId" = n."notificationId"
             LEFT JOIN users u ON n."createdBy" = u."userId"
             WHERE nr."userId" = $1
             ORDER BY n."createdAt" DESC
             LIMIT $2`,
            [userId, limit]
        );
        return res.rows;
    }

    async markAsRead(notificationId, userId) {
        const res = await db.query(
            `UPDATE notification_recipients
             SET "isRead" = TRUE, "readAt" = COALESCE("readAt", CURRENT_TIMESTAMP)
             WHERE "notificationId" = $1 AND "userId" = $2
             RETURNING *`,
            [notificationId, userId]
        );
        return res.rows[0];
    }

    async markAllAsRead(userId) {
        await db.query(
            `UPDATE notification_recipients
             SET "isRead" = TRUE, "readAt" = CURRENT_TIMESTAMP
             WHERE "userId" = $1 AND "isRead" = FALSE`,
            [userId]
        );
        return { success: true };
    }

    async findTeacherByUserId(userId) {
        const res = await db.query(
            `SELECT * FROM teachers WHERE "userId" = $1`,
            [userId]
        );
        return res.rows[0];
    }
}

module.exports = new NotificationRepository();
