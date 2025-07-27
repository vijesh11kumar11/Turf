const express = require('express');
const router = express.Router();
const UserpostController = require('../controllers/UserpostController');
const { verifyToken } = require('../middleware/auth');
const upload = require('../middleware/upload');

router.post('/upload', verifyToken, upload.single('image'), UserpostController.uploadPost);
router.get('/my-posts', verifyToken, UserpostController.getUserPosts);
router.patch('/edit-caption/:postId', verifyToken, UserpostController.editCaption);
router.delete('/delete/:postId', verifyToken, UserpostController.deletePost);

module.exports = router;
