const Post = require('../models/Post');
const Turf = require('../models/Turf');
const Owner = require('../models/Owner');
const path = require('path');
const fs = require('fs');

// Upload a new post
exports.uploadPost = async (req, res) => {
  try {
    console.log('--- Post Upload Debug ---');
    console.log('Request body:', req.body);
    console.log('Request file:', req.file);
    console.log('Request files:', req.files);
    console.log('Content-Type:', req.headers['content-type']);
    console.log('User:', req.user);
    console.log('Raw body keys:', Object.keys(req.body || {}));
    console.log('-------------------------');

    const { description } = req.body;
    
    // The JWT should contain userId and role
    const userId = req.user.userId;
    const userRole = req.user.role;
    
    console.log('PostController - userId from JWT:', userId);
    console.log('PostController - userRole from JWT:', userRole);

    // Validate required fields
    if (!description || !description.trim()) {
      return res.status(400).json({ error: 'Description is required' });
    }

    if (!req.file) {
      console.log('❌ No file received in req.file');
      return res.status(400).json({ error: 'Media file is required' });
    }

    console.log('✅ File received:', {
      filename: req.file.filename,
      originalname: req.file.originalname,
      mimetype: req.file.mimetype,
      size: req.file.size
    });

    // For turf posts, we need to find the owner by userId
    // But since Owner model doesn't have userId, we need to find by phone
    // Let's get the user first, then find owner by phone
    const user = await require('../models/User').findOne({ userId: userId });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    console.log('PostController - found user:', user.phone);

    // Find the owner by the user's phone number
    const owner = await Owner.findOne({ phone: user.phone }).populate('turf');
    console.log('PostController - found owner:', owner ? owner._id : 'not found');
    
    if (!owner) {
      return res.status(404).json({ error: 'Owner not found. Only turf owners can upload posts here.' });
    }

    // Ensure owner has a turf
    let turf = owner.turf;
    if (!turf) {
      // Create a basic turf if it doesn't exist
      turf = new Turf({
        turfName: owner.turfName,
        location: owner.address,
        timings: '9AM - 9PM',
        facilities: ['Football'],
        bio: `Welcome to ${owner.turfName}`,
        images: []
      });
      await turf.save();
      
      // Link turf to owner
      owner.turf = turf._id;
      await owner.save();
    }

    // Determine media type
    const mediaType = req.file.mimetype.startsWith('image/') ? 'image' : 'video';
    const mediaUrl = `/uploads/${req.file.filename}`;

    // Create new post
    const newPost = new Post({
      ownerId: owner._id,
      turfId: turf._id,
      description: description.trim(),
      mediaUrl: mediaUrl,
      mediaType: mediaType,
      likes: [],
      comments: []
    });

    await newPost.save();

    // Add post image/video URL to turf's images array
    turf.images.push(mediaUrl);
    await turf.save();

    // Populate the post for response
    const populatedPost = await Post.findById(newPost._id)
      .populate('ownerId', 'username turfName')
      .populate('turfId', 'turfName location')
      .lean();

    res.status(201).json({
      success: true,
      message: 'Post uploaded successfully',
      post: populatedPost,
      mediaUrl: `${req.protocol}://${req.get('host')}${mediaUrl}`
    });

  } catch (err) {
    console.error('Error uploading post:', err);
    
    // Clean up uploaded file if there was an error
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Get posts for a specific turf/owner
exports.getTurfPosts = async (req, res) => {
  try {
    const { ownerId } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    // Find posts for the owner
    const posts = await Post.find({ 
      ownerId: ownerId,
      isActive: true 
    })
    .populate('ownerId', 'username turfName')
    .populate('turfId', 'turfName location')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

    // Add full URLs for media
    const postsWithUrls = posts.map(post => ({
      ...post,
      mediaUrl: `${req.protocol}://${req.get('host')}${post.mediaUrl}`,
      likesCount: post.likes.length,
      commentsCount: post.comments.length
    }));

    const totalPosts = await Post.countDocuments({ 
      ownerId: ownerId,
      isActive: true 
    });

    res.json({
      success: true,
      posts: postsWithUrls,
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(totalPosts / limit),
        totalPosts: totalPosts,
        hasNextPage: page < Math.ceil(totalPosts / limit),
        hasPreviousPage: page > 1
      }
    });

  } catch (err) {
    console.error('Error fetching turf posts:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Delete a post
exports.deletePost = async (req, res) => {
  try {
    const { postId } = req.params;
    const userPhone = req.user.phone;

    // Find owner by phone
    const owner = await Owner.findOne({ phone: userPhone });
    if (!owner) {
      return res.status(404).json({ error: 'Owner not found' });
    }

    const post = await Post.findOne({ _id: postId, ownerId: owner._id });
    if (!post) {
      return res.status(404).json({ error: 'Post not found or unauthorized' });
    }

    // Remove from turf's images array
    await Turf.findByIdAndUpdate(post.turfId, {
      $pull: { images: post.mediaUrl }
    });

    // Delete the file
    const filePath = path.join(__dirname, '..', 'uploads', path.basename(post.mediaUrl));
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    // Soft delete the post
    post.isActive = false;
    await post.save();

    res.json({
      success: true,
      message: 'Post deleted successfully'
    });

  } catch (err) {
    console.error('Error deleting post:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Like/Unlike a post
exports.toggleLike = async (req, res) => {
  try {
    const { postId } = req.params;
    const userPhone = req.user.phone;

    // Find user by phone (could be Owner or User)
    let userId;
    const owner = await Owner.findOne({ phone: userPhone });
    if (owner) {
      userId = owner._id;
    } else {
      const user = await require('../models/User').findOne({ phone: userPhone });
      if (user) {
        userId = user._id;
      }
    }

    if (!userId) {
      return res.status(404).json({ error: 'User not found' });
    }

    const post = await Post.findById(postId);
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    const likeIndex = post.likes.indexOf(userId);
    
    if (likeIndex === -1) {
      // Add like
      post.likes.push(userId);
    } else {
      // Remove like
      post.likes.splice(likeIndex, 1);
    }

    await post.save();

    res.json({
      success: true,
      liked: likeIndex === -1,
      likesCount: post.likes.length
    });

  } catch (err) {
    console.error('Error toggling like:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};
