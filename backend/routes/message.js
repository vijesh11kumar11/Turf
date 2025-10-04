const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth');
const messageController = require('../controllers/messageController');
const { upload } = require('../middleware/upload');

// Send a message from one user to another
router.post('/send', verifyToken, messageController.sendMessage);
// Send a media message (image/video/file)
router.post('/send-media', verifyToken, upload.single('media'), messageController.sendMedia);

// Get messages between two users (chat conversation)
router.get('/chat/:receiverUserId', verifyToken, messageController.getMessages);

// Get chat list for current user (Instagram-like chat list)
router.get('/chats', verifyToken, messageController.getChatList);

// Get unread message count for current user
router.get('/unread-count', verifyToken, messageController.getUnreadCount);

// Share a post to another user
router.post('/share-post', verifyToken, messageController.sharePost);

module.exports = router;
