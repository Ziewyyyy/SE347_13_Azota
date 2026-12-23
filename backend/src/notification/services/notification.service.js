const notifRepo = require('../repositories/notification.repository');
const classRepo = require('../../class/repositories/class.repository');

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
    async notifyClass({ classId, title, message }, currentUser) {
        if (currentUser.role !== 'TEACHER' && currentUser.role !== 'ADMIN') {
            const error = new Error('Bạn không có quyền thực hiện hành động này');
            error.statusCode = 403;
            throw error;
        }

        const classVar = await classRepo.findById(classId);
        if (!classVar) {
            const error = new Error('Lớp học không tồn tại');
            error.statusCode = 404;
            throw error;
        }

        if (currentUser.role === 'TEACHER') {
            const teacher = await notifRepo.findTeacherByUserId(currentUser.userId);
            if (!teacher || classVar.teacherId !== teacher.teacherId) {
                const error = new Error('Bạn không có quyền gửi thông báo cho lớp học này');
                error.statusCode = 403;
                throw error;
            }
        }

        return await notifRepo.createForClassMembers(classVar.classId, { title, message }, currentUser);
    }
}

module.exports = new NotificationService();
