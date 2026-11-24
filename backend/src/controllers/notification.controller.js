const notifService = require('../services/notification.service');

class NotificationController {
    async getMyNotifications(req, res, next) {
        try {
            const result = await notifService.getMyNotifications(req.user);
            res.status(200).json({
                success: true,
                data: result
            });
        } catch (err) {
            next(err);
        }
    }

    async markAsRead(req, res, next) {
        try {
            const { id } = req.params;
            const updated = await notifService.markAsRead(id, req.user);
            res.status(200).json({
                success: true,
                message: 'Đã đánh dấu thông báo là đã đọc',
                data: updated
            });
        } catch (err) {
            next(err);
        }
    }

    async markAllAsRead(req, res, next) {
        try {
            await notifService.markAllAsRead(req.user);
            res.status(200).json({
                success: true,
                message: 'Đã đánh dấu tất cả thông báo là đã đọc'
            });
        } catch (err) {
            next(err);
        }
    }
}

module.exports = new NotificationController();
