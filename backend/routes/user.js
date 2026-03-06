const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { verifyToken } = require('../middleware/auth');
const authenticate = require('../middleware/authenticate');
const { upload } = require('../middleware/upload');

// ✅ ADD THIS import (local route)
const userPostRoutes = require('./Userpost');
const notificationRoutes = require('./notification');
const messageRoutes = require('./message');

// ✅ Existing profile routes
router.get('/profile', verifyToken, userController.getProfile);
router.get('/profile/:userId', verifyToken, userController.getUserProfileById);
router.patch('/update-profile', verifyToken, upload.single('profilePhoto'), userController.updateProfile);

// Location update — works for both user and owner roles
router.get('/location', authenticate, userController.getLocation);
router.patch('/location', authenticate, userController.updateLocation);

// ✅ NEST the /user-post routes here under /user
router.use('/post', userPostRoutes); // Now /user/post/upload, /user/post/my-posts, etc.

// ✅ NEST the notification routes here under /user
router.use('/notifications', notificationRoutes); // Now /user/notifications, /user/notifications/:id/read

// ✅ NEST the message routes here under /user
router.use('/messages', messageRoutes); // Now /user/messages/send, /user/messages/chats, etc.

// Route to connect or disconnect with another user
router.patch('/connect', verifyToken, userController.connectUser);

// Route to check connection status with another user
router.get('/connection-status/:targetUserId', verifyToken, userController.getConnectionStatus);

// Route to get connected users (for sharing posts)
router.get('/connected-users', verifyToken, userController.getConnectedUsers);

// Route to get all users (for connections display)
router.get('/all-users', verifyToken, userController.getAllUsers);

// Route to get connections for a specific user
router.get('/connections/:targetUserId', verifyToken, userController.getUserConnections);

router.get('/search', verifyToken, userController.searchUsers);

module.exports = router;
