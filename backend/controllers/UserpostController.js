const Post = require('../models/UserPost');
const User = require('../models/User');
const mongoose = require('mongoose');

// Upload a new post
exports.uploadPost = async (req, res) => {
  try {
    const userId = req.userId;
    const caption = req.body.caption || '';

    if (!req.file) {
      return res.status(400).json({ error: 'No image file uploaded' });
    }

    const imageUrl = `/uploads/${req.file.filename}`;
    const user = await User.findOne({ userId });

    if (!user) return res.status(404).json({ error: 'User not found' });

    const newPost = new Post({ user: user._id, imageUrl, caption });
    await newPost.save();

    res.json({ success: true, post: newPost });
  } catch (err) {
    console.error('Error uploading post:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Get posts for a specific user
exports.getUserPosts = async (req, res) => {
  try {
    const userId = req.userId;
    console.log('getUserPosts - userId from req:', userId);
    
    const user = await User.findOne({ userId });
    console.log('getUserPosts - found user:', user ? user._id : 'not found');

    if (!user) {
      console.log('getUserPosts - User not found for userId:', userId);
      return res.status(404).json({ error: 'User not found. Please log in again.' });
    }

    const posts = await Post.find({ user: user._id }).sort({ createdAt: -1 });
    console.log('getUserPosts - found posts count:', posts.length);
    
    res.json({ success: true, posts });
  } catch (err) {
    console.error('Error fetching posts:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Edit post caption
exports.editCaption = async (req, res) => {
  try {
    const userId = req.userId;
    const { postId } = req.params;
    const { caption } = req.body;

    const user = await User.findOne({ userId });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const post = await Post.findOne({ _id: postId, user: user._id });
    if (!post) return res.status(404).json({ error: 'Post not found or unauthorized' });

    post.caption = caption || '';
    await post.save();

    res.json({ success: true, message: 'Caption updated successfully', post });
  } catch (err) {
    console.error('Error editing caption:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Delete post
exports.deletePost = async (req, res) => {
  try {
    const userId = req.userId;
    const { postId } = req.params;

    console.log('Delete request - userId:', userId, 'postId:', postId);

    // Validate ObjectId format
    if (!mongoose.Types.ObjectId.isValid(postId)) {
      console.log('Invalid postId format:', postId);
      return res.status(400).json({ error: 'Invalid post ID format' });
    }

    const user = await User.findOne({ userId });
    if (!user) {
      console.log('User not found for userId:', userId);
      return res.status(404).json({ error: 'User not found' });
    }

    console.log('Found user:', user._id);

    const post = await Post.findOne({ _id: new mongoose.Types.ObjectId(postId), user: user._id });
    if (!post) {
      console.log('Post not found or unauthorized. postId:', postId, 'user._id:', user._id);
      return res.status(404).json({ error: 'Post not found or unauthorized' });
    }

    console.log('Found post, attempting to delete...');
    await Post.deleteOne({ _id: new mongoose.Types.ObjectId(postId) });
    console.log('Post deleted successfully');

    res.json({ success: true, message: 'Post deleted successfully' });
  } catch (err) {
    console.error('Error deleting post:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};
