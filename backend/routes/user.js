const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { verifyToken } = require('../middleware/auth'); // ✅ Import verifyToken correctly
const upload = require('../middleware/upload');

// Route to get user profile
router.get('/profile', verifyToken, userController.getProfile);

// Route to update user profile (bio and profile photo)
router.patch('/update-profile', verifyToken, upload.single('profilePhoto'), userController.updateProfile);

module.exports = router;
