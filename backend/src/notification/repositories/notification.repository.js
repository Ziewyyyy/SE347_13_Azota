const db = require('../config/database');

class NotificationRepository {
    async create({ userId, title, message, type = 'GENERAL', referenceId = null }) {
        const res = await db.query(
            `INSERT INTO notifications ("userId", "title", "message", "type", "referenceId")
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [userId, title.trim(), message.trim(), type, referenceId]
        );
        return res.rows[0];
    }

    async createForClassMembers(classId, { title, message, type = 'GENERAL', referenceId = null }) {
        // Gửi thông báo đến toàn bộ sinh viên trong lớp
        const membersRes = await db.query(
            `SELECT s."userId" 
             FROM class_members cm
             INNER JOIN students s ON cm."studentId" = s."studentId"
             WHERE cm."classId" = $1 AND cm."status" = 'ACTIVE'`,
            [classId]
        );

        const notifications = [];
        for (const row of membersRes.rows) {
            const notif = await this.create({
                userId: row.userId,
                title,
                message,
                type,
                referenceId
            });
            notifications.push(notif);
        }
        return notifications;
    }

    async findByUserId(userId, limit = 30) {
        const res = await db.query(
            `SELECT * FROM notifications 
             WHERE "userId" = $1 
             ORDER BY "createdAt" DESC 
             LIMIT $2`,
            [userId, limit]
        );
        return res.rows;
    }

    async markAsRead(notificationId, userId) {
        const res = await db.query(
            `UPDATE notifications 
             SET "isRead" = TRUE 
             WHERE "notificationId" = $1 AND "userId" = $2 
             RETURNING *`,
            [notificationId, userId]
        );
        return res.rows[0];
    }

    async markAllAsRead(userId) {
        await db.query(
            `UPDATE notifications 
             SET "isRead" = TRUE 
             WHERE "userId" = $1 AND "isRead" = FALSE`,
            [userId]
        );
        return { success: true };
    }
}

module.exports = new NotificationRepository();
