const express = require('express');
const router = express.Router();
const UserpostController = require('../controllers/UserpostController');
const { verifyToken } = require('../middleware/auth');
const { upload } = require('../middleware/upload');

router.post('/upload', verifyToken, upload.single('image'), UserpostController.uploadPost);
router.get('/my-posts', verifyToken, UserpostController.getUserPosts);
router.get('/user/:userId', verifyToken, UserpostController.getPostsByUserId);
router.patch('/edit-caption/:postId', verifyToken, UserpostController.editCaption);
router.delete('/delete/:postId', verifyToken, UserpostController.deletePost);
router.post('/like/:postId', verifyToken, UserpostController.toggleLikePost);
router.post('/comment/:postId', verifyToken, UserpostController.addComment);
router.get('/comments/:postId', verifyToken, UserpostController.getComments);
router.get('/feed', verifyToken, UserpostController.getAllUserPosts);

// Temporary test route to validate upload.single functionality
router.post('/test-upload', upload.single('testFile'), (req, res) => {
  if (req.file) {
    res.status(200).json({ message: 'File uploaded successfully', file: req.file });
  } else {
    res.status(400).json({ error: 'No file uploaded' });
  }
});

module.exports = router;
