const Post = require('../models/UserPost');
const User = require('../models/User');
const Notification = require('../models/Notification');
const mongoose = require('mongoose');




// Get all user posts (for feed)
exports.getAllUserPosts = async (req, res) => {
  try {
    const userId = req.userId; // Current logged-in user's ID
    const currentUser = await User.findOne({ userId });
    
  const posts = await Post.find({ isActive: true })
      .populate('user', 'userId username profilePhoto') // include userId, username and profile image
      .populate('likes', 'userId') // populate likes to check if current user liked
      .sort({ createdAt: -1 });

    // Add isLiked status for each post
    const postsWithLikeStatus = posts.map(post => {
      const isLiked = currentUser ? post.likes.some(like => like._id.toString() === currentUser._id.toString()) : false;
      return {
        ...post.toObject(),
        isLiked,
        likesCount: post.likes.length
      };
    });

    res.json({ success: true, posts: postsWithLikeStatus });
  } catch (err) {
    console.error('Error fetching all user posts:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};


// Like/Unlike post
exports.toggleLikePost = async (req, res) => {
  try {
    const userId = req.userId;
    const { postId } = req.params;

    const user = await User.findOne({ userId });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const post = await Post.findById(postId).populate('user');
    if (!post) return res.status(404).json({ error: 'Post not found' });

    const userObjectId = user._id.toString();
    const index = post.likes.findIndex(likeId => likeId.toString() === userObjectId);
    
    if (index !== -1) {
      post.likes.splice(index, 1); // Unlike
    } else {
      post.likes.push(user._id); // Like
      
      // Create notification if user is liking someone else's post
      if (post.user._id.toString() !== userObjectId) {
        await Notification.create({
          user: post.user._id, // Post owner receives the notification
          message: `${user.username} liked your photo`,
          post: post._id
        });
      }
    }

    await post.save();
    res.json({ success: true, liked: index === -1, likesCount: post.likes.length });
  } catch (err) {
    console.error('Error toggling like:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};


// Comment on post
exports.addComment = async (req, res) => {
  try {
    const userId = req.userId;
    const { postId } = req.params;
    const { text } = req.body;

    const user = await User.findOne({ userId });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const post = await Post.findById(postId).populate('user');
    if (!post) return res.status(404).json({ error: 'Post not found' });

    post.comments.push({ user: user._id, text });
    
    // Create notification if user is commenting on someone else's post
    if (post.user._id.toString() !== user._id.toString()) {
      await Notification.create({
        user: post.user._id, // Post owner receives the notification
        message: `${user.username} commented on your photo`,
        post: post._id
      });
    }
    
    await post.save();

    // Populate comments with user data for response
    await post.populate('comments.user', 'username profilePhoto');

    res.json({ success: true, comments: post.comments });
  } catch (err) {
    console.error('Error adding comment:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};


// Get comments
exports.getComments = async (req, res) => {
  try {
    const { postId } = req.params;
    const post = await Post.findById(postId).populate('comments.user', 'username profilePhoto');
    if (!post) return res.status(404).json({ error: 'Post not found' });

    res.json({ success: true, comments: post.comments });
  } catch (err) {
    console.error('Error fetching comments:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};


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

  const posts = await Post.find({ user: user._id, isActive: true })
      .populate('user', 'username profilePhoto')
      .populate('likes', 'username')
      .sort({ createdAt: -1 });
    
    console.log('getUserPosts - found posts count:', posts.length);
    
    // Add username to each post for display
    const postsWithUsername = posts.map(post => ({
      ...post.toObject(),
      username: post.user.username
    }));
    
    res.json({ success: true, posts: postsWithUsername });
  } catch (err) {
    console.error('Error fetching posts:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Get posts by specific user ID (for viewing other users' profiles)
exports.getPostsByUserId = async (req, res) => {
  try {
    const { userId } = req.params;
    console.log('getPostsByUserId - userId:', userId);
    
    const user = await User.findOne({ userId });
    console.log('getPostsByUserId - found user:', user ? user._id : 'not found');

    if (!user) {
      console.log('getPostsByUserId - User not found for userId:', userId);
      return res.status(404).json({ error: 'User not found' });
    }

  const posts = await Post.find({ user: user._id, isActive: true })
      .populate('user', 'username profilePhoto')
      .populate('likes', 'username')
      .sort({ createdAt: -1 });
    
    console.log('getPostsByUserId - found posts count:', posts.length);
    
    // Add username to each post for display
    const postsWithUsername = posts.map(post => ({
      ...post.toObject(),
      username: post.user.username
    }));
    
    res.json({ success: true, posts: postsWithUsername });
  } catch (err) {
    console.error('Error fetching user posts:', err);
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
  post.isActive = false;
  await post.save();
  console.log('Post soft deleted successfully');

    res.json({ success: true, message: 'Post deleted successfully' });
  } catch (err) {
    console.error('Error deleting post:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Delete user post
exports.deleteUserPost = async (req, res) => {
  try {
    const userId = req.userId;
    const { postId } = req.params;

    // Validate ObjectId format
    if (!mongoose.Types.ObjectId.isValid(postId)) {
      return res.status(400).json({ error: 'Invalid post ID format' });
    }

    const user = await User.findOne({ userId });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const post = await Post.findOne({ _id: new mongoose.Types.ObjectId(postId), user: user._id });
    if (!post) {
      return res.status(404).json({ error: 'Post not found or unauthorized' });
    }

    post.isActive = false;
    await post.save();

    res.json({ success: true, message: 'User post soft deleted successfully' });
  } catch (err) {
    console.error('Error deleting user post:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};
