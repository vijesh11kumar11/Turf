const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notificationController');
const { verifyToken } = require('../middleware/auth');

// Route to get all notifications
router.get('/', verifyToken, notificationController.getNotifications);

// Route to get unread notification count
router.get('/unread-count', verifyToken, notificationController.getUnreadCount);

// Route to mark all notifications as read
router.patch('/mark-all-read', verifyToken, notificationController.markAllAsRead);

// Route to mark notification as read
router.patch('/:notificationId/read', verifyToken, notificationController.markAsRead);

module.exports = router;
