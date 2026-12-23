const notifService = require('../services/notification.service');
const { z } = require('zod');

const announcementSchema = z.strictObject({
    title: z.string().trim().min(1).max(255),
    message: z.string().trim().min(1).max(5000)
});

class NotificationController {
    async notifyClass(req, res, next) {
        try {
            const body = announcementSchema.parse(req.body);
            const data = await notifService.notifyClass({ ...body, classId: req.params.classId }, req.user);
            res.status(201).json({ success: true, data });
        } catch (error) {
            next(error);
        }
    }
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
