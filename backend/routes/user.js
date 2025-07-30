const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { verifyToken } = require('../middleware/auth');
const upload = require('../middleware/upload');

// ✅ ADD THIS import (local route)
const userPostRoutes = require('./Userpost');

// ✅ Existing profile routes
router.get('/profile', verifyToken, userController.getProfile);
router.get('/profile/:userId', verifyToken, userController.getUserProfileById);
router.patch('/update-profile', verifyToken, upload.single('profilePhoto'), userController.updateProfile);

// ✅ NEST the /user-post routes here under /user
router.use('/post', userPostRoutes); // Now /user/post/upload, /user/post/my-posts, etc.

module.exports = router;
