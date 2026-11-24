const notifRepo = require('../repositories/notification.respository');

class NotificationService {
    async getMyNotifications(currentUser) {
        const notifications = await notifRepo.findByUserId(currentUser.userId);
        const unreadCount = notifications.filter(n => !n.isRead).length;
        return {
            unreadCount,
            total: notifications.length,
            notifications
        };
    }

    async markAsRead(notificationId, currentUser) {
        const updated = await notifRepo.markAsRead(notificationId, currentUser.userId);
        if (!updated) {
            const error = new Error('Thông báo không tồn tại');
            error.statusCode = 404;
            throw error;
        }
        return updated;
    }

    async markAllAsRead(currentUser) {
        return await notifRepo.markAllAsRead(currentUser.userId);
    }

    // Helper tạo thông báo nội bộ
    async notifyClass({ classId, title, message, type, referenceId }) {
        return await notifRepo.createForClassMembers(classId, { title, message, type, referenceId });
    }
}

module.exports = new NotificationService();
