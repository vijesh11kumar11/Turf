const express = require('express');
const router = express.Router();
const multer = require('multer');
const { verifyToken } = require('../middleware/auth');
const userController = require('../controllers/userController');

// Multer setup for handling profile photo uploa]d
const upload = multer({
  dest: 'uploads/',
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  },
  limits: {
    fileSize: 2 * 1024 * 1024, // Limit file size to 2MB
  },
});

// Route to update profile (bio and profile photo)
router.patch('/update-profile', verifyToken, upload.single('profilePhoto'), userController.updateProfile);

module.exports = router;
