// const Post = require('../models/Post');
// const Turf = require('../models/Turf');
// const Owner = require('../models/Owner');
// const path = require('path');
// const fs = require('fs');

// // Upload a new post
// exports.uploadPost = async (req, res) => {
//   try {
//     console.log('--- Post Upload Debug ---');
//     console.log('Request body:', req.body);
//     console.log('Request file:', req.file);
//     console.log('Request files:', req.files);
//     console.log('Content-Type:', req.headers['content-type']);
//     console.log('User:', req.user);
//     console.log('Raw body keys:', Object.keys(req.body || {}));
//     console.log('-------------------------');

//     const { description } = req.body;
    
//     // The JWT should contain userId and role
//     const userId = req.user.userId;
//     const userRole = req.user.role;
    
//     console.log('PostController - userId from JWT:', userId);
//     console.log('PostController - userRole from JWT:', userRole);

//     // Validate required fields
//     if (!description || !description.trim()) {
//       return res.status(400).json({ error: 'Description is required' });
//     }

//     if (!req.file) {
//       console.log('❌ No file received in req.file');
//       return res.status(400).json({ error: 'Media file is required' });
//     }

//     console.log('✅ File received:', {
//       filename: req.file.filename,
//       originalname: req.file.originalname,
//       mimetype: req.file.mimetype,
//       size: req.file.size
//     });

//     // For turf posts, we need to find the owner by userId
//     // But since Owner model doesn't have userId, we need to find by phone
//     // Let's get the user first, then find owner by phone
//     const user = await require('../models/User').findOne({ userId: userId });
//     if (!user) {
//       return res.status(404).json({ error: 'User not found' });
//     }
    
//     console.log('PostController - found user:', user.phone);

//     // Find the owner by the user's phone number
//     const owner = await Owner.findOne({ phone: user.phone }).populate('turf');
//     console.log('PostController - found owner:', owner ? owner._id : 'not found');
    
//     if (!owner) {
//       return res.status(404).json({ error: 'Owner not found. Only turf owners can upload posts here.' });
//     }

//     // Ensure owner has a turf
//     let turf = owner.turf;
//     if (!turf) {
//       // Create a basic turf if it doesn't exist
//       turf = new Turf({
//         turfName: owner.turfName,
//         location: owner.address,
//         timings: '9AM - 9PM',
//         facilities: ['Football'],
//         bio: `Welcome to ${owner.turfName}`,
//         images: []
//       });
//       await turf.save();
      
//       // Link turf to owner
//       owner.turf = turf._id;
//       await owner.save();
//     }

//     // Determine media type
//     const mediaType = req.file.mimetype.startsWith('image/') ? 'image' : 'video';
//     const mediaUrl = `/uploads/${req.file.filename}`;

//     // Create new post
//     const newPost = new Post({
//       ownerId: owner._id,
//       turfId: turf._id,
//       description: description.trim(),
//       mediaUrl: mediaUrl,
//       mediaType: mediaType,
//       likes: [],
//       comments: []
//     });

//     await newPost.save();

//     // Add post image/video URL to turf's images array
//     turf.images.push(mediaUrl);
//     await turf.save();

//     // Populate the post for response
//     const populatedPost = await Post.findById(newPost._id)
//       .populate('ownerId', 'username turfName')
//       .populate('turfId', 'turfName location')
//       .lean();

//     res.status(201).json({
//       success: true,
//       message: 'Post uploaded successfully',
//       post: populatedPost,
//       mediaUrl: `${req.protocol}://${req.get('host')}${mediaUrl}`
//     });

//   } catch (err) {
//     console.error('Error uploading post:', err);
    
//     // Clean up uploaded file if there was an error
//     if (req.file && fs.existsSync(req.file.path)) {
//       fs.unlinkSync(req.file.path);
//     }
    
//     res.status(500).json({ error: 'Internal server error' });
//   }
// };

// // Get posts for a specific turf/owner
// exports.getTurfPosts = async (req, res) => {
//   try {
//     const { ownerId } = req.params;
//     const page = parseInt(req.query.page) || 1;
//     const limit = parseInt(req.query.limit) || 10;
//     const skip = (page - 1) * limit;

//     // Find posts for the owner
//     const posts = await Post.find({ 
//       ownerId: ownerId,
//       isActive: true 
//     })
//     .populate('ownerId', 'username turfName')
//     .populate('turfId', 'turfName location')
//     .sort({ createdAt: -1 })
//     .skip(skip)
//     .limit(limit)
//     .lean();

//     // Add full URLs for media
//     const postsWithUrls = posts.map(post => ({
//       ...post,
//       mediaUrl: `${req.protocol}://${req.get('host')}${post.mediaUrl}`,
//       likesCount: post.likes.length,
//       commentsCount: post.comments.length
//     }));

//     const totalPosts = await Post.countDocuments({ 
//       ownerId: ownerId,
//       isActive: true 
//     });

//     res.json({
//       success: true,
//       posts: postsWithUrls,
//       pagination: {
//         currentPage: page,
//         totalPages: Math.ceil(totalPosts / limit),
//         totalPosts: totalPosts,
//         hasNextPage: page < Math.ceil(totalPosts / limit),
//         hasPreviousPage: page > 1
//       }
//     });

//   } catch (err) {
//     console.error('Error fetching turf posts:', err);
//     res.status(500).json({ error: 'Internal server error' });
//   }
// };

// // Delete a post
// exports.deletePost = async (req, res) => {
//   try {
//     const { postId } = req.params;
//     const userPhone = req.user.phone;

//     // Find owner by phone
//     const owner = await Owner.findOne({ phone: userPhone });
//     if (!owner) {
//       return res.status(404).json({ error: 'Owner not found' });
//     }

//     const post = await Post.findOne({ _id: postId, ownerId: owner._id });
//     if (!post) {
//       return res.status(404).json({ error: 'Post not found or unauthorized' });
//     }

//     // Remove from turf's images array
//     await Turf.findByIdAndUpdate(post.turfId, {
//       $pull: { images: post.mediaUrl }
//     });

//     // Delete the file
//     const filePath = path.join(__dirname, '..', 'uploads', path.basename(post.mediaUrl));
//     if (fs.existsSync(filePath)) {
//       fs.unlinkSync(filePath);
//     }

//     // Soft delete the post
//     post.isActive = false;
//     await post.save();

//     res.json({
//       success: true,
//       message: 'Post deleted successfully'
//     });

//   } catch (err) {
//     console.error('Error deleting post:', err);
//     res.status(500).json({ error: 'Internal server error' });
//   }
// };

// // Like/Unlike a post
// exports.toggleLike = async (req, res) => {
//   try {
//     const { postId } = req.params;
//     const userPhone = req.user.phone;

//     // Find user by phone (could be Owner or User)
//     let userId;
//     const owner = await Owner.findOne({ phone: userPhone });
//     if (owner) {
//       userId = owner._id;
//     } else {
//       const user = await require('../models/User').findOne({ phone: userPhone });
//       if (user) {
//         userId = user._id;
//       }
//     }

//     if (!userId) {
//       return res.status(404).json({ error: 'User not found' });
//     }

//     const post = await Post.findById(postId);
//     if (!post) {
//       return res.status(404).json({ error: 'Post not found' });
//     }

//     const likeIndex = post.likes.indexOf(userId);
    
//     if (likeIndex === -1) {
//       // Add like
//       post.likes.push(userId);
//     } else {
//       // Remove like
//       post.likes.splice(likeIndex, 1);
//     }

//     await post.save();

//     res.json({
//       success: true,
//       liked: likeIndex === -1,
//       likesCount: post.likes.length
//     });

//   } catch (err) {
//     console.error('Error toggling like:', err);
//     res.status(500).json({ error: 'Internal server error' });
//   }
// };


const Post = require('../models/Post');
const Turf = require('../models/Turf');
const Owner = require('../models/Owner');
const mongoose = require('mongoose');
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
  // Prefer principal (resolved from token) to avoid phone-based ambiguous lookups
  const principal = req.principal;
  const userPhone = req.user.phone; // legacy

    // Validate required fields
    if (!description || !description.trim()) {
      return res.status(400).json({ error: 'Description is required' });
    }

    // Handle both single file (req.file) and multiple field names (req.files)
    let uploadedFile = null;
    
    if (req.file) {
      uploadedFile = req.file;
    } else if (req.files) {
      // Check for either 'media' or 'image' field
      if (req.files.media && req.files.media[0]) {
        uploadedFile = req.files.media[0];
      } else if (req.files.image && req.files.image[0]) {
        uploadedFile = req.files.image[0];
      }
    }

    if (!uploadedFile) {
      console.log('❌ No file received in req.file or req.files');
      return res.status(400).json({ error: 'Media file is required' });
    }

    console.log('✅ File received:', {
      filename: uploadedFile.filename,
      originalname: uploadedFile.originalname,
      mimetype: uploadedFile.mimetype,
      size: uploadedFile.size
    });


    // Resolve owner: if principal is owner use it; else fallback to phone lookup
    let owner;
    if (principal?.type === 'owner') {
      owner = await Owner.findById(principal.id).populate('turf');
    } else {
      owner = await Owner.findOne({ phone: userPhone }).populate('turf');
    }
    if (!owner) {
      return res.status(404).json({ error: 'Owner not found' });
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
    const mediaType = uploadedFile.mimetype.startsWith('image/') ? 'image' : 'video';
    const mediaUrl = `/uploads/${uploadedFile.filename}`;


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

    // First, find the owner by custom ownerId or MongoDB _id
    let owner;
    if (mongoose.Types.ObjectId.isValid(ownerId)) {
      owner = await Owner.findById(ownerId);
      console.log('📍 Found by MongoDB ObjectId:', owner ? 'Yes' : 'No');
    } else {
      owner = await Owner.findOne({ ownerId });
      console.log('📍 Found by custom ownerId:', owner ? 'Yes' : 'No');
    }

    if (!owner) {
      console.log('❌ Owner not found for:', ownerId);
      return res.status(404).json({ error: 'Owner not found' });
    }

    console.log('✅ Using owner._id for posts query:', owner._id);

    // Use the MongoDB _id to find posts
    const posts = await Post.find({
      ownerId: owner._id, // Use the MongoDB ObjectId, not the custom ownerId
      isActive: true
    })
    .populate({
      path: 'ownerId',
      select: 'username turfName',
      populate: {
        path: 'turf',
        select: 'logo'
      }
    })
    .populate('turfId', 'turfName location')
    .populate({
      path: 'comments.userId',
      model: 'Owner', // Explicitly specify the model
      select: 'username turfName',
      populate: {
        path: 'turf',
        select: 'logo'
      }
    })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();


    // Add full URLs for media and profile pictures
    const postsWithUrls = posts.map(post => ({
      ...post,
      mediaUrl: `${req.protocol}://${req.get('host')}${post.mediaUrl}`,
      likesCount: post.likes.length,
      commentsCount: post.comments.length,
      ownerId: {
        ...post.ownerId,
        profilePicture: post.ownerId?.turf?.logo
          ? `${req.protocol}://${req.get('host')}${post.ownerId.turf.logo}`
          : null
      },
      comments: post.comments.map(comment => ({
        ...comment,
        userId: comment.userId ? {
          ...comment.userId,
          profilePicture: comment.userId.turf?.logo
            ? `${req.protocol}://${req.get('host')}${comment.userId.turf.logo}`
            : null
        } : null
      }))
    }));


    const totalPosts = await Post.countDocuments({
      ownerId: owner._id, // ✅ Use the MongoDB ObjectId, not the parameter ownerId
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
  const principal = req.principal;
  const userPhone = req.user.phone;


    // Resolve owner via principal when possible
    let owner;
    if (principal?.type === 'owner') {
      owner = await Owner.findById(principal.id);
    } else {
      owner = await Owner.findOne({ phone: userPhone });
    }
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
  const principal = req.principal;
  const userPhone = req.user.phone;


    // Find user by phone (could be Owner or User)
    let userId;
    if (principal) {
      userId = principal.id; // canonical ObjectId
    } else {
      const owner = await Owner.findOne({ phone: userPhone });
      if (owner) userId = owner._id; else {
        const user = await require('../models/User').findOne({ phone: userPhone });
        if (user) userId = user._id;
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


// Get a single post by ID
exports.getPost = async (req, res) => {
  try {
    const { postId } = req.params;

    const post = await Post.findOne({ _id: postId, isActive: true })
      .populate({
        path: 'ownerId',
        select: 'username turfName',
        populate: {
          path: 'turf',
          select: 'logo'
        }
      })
      .populate('turfId', 'name')
      .populate({
        path: 'comments.userId',
        model: 'Owner',
        select: 'username turfName',
        populate: {
          path: 'turf',
          select: 'logo'
        }
      })
      .sort({ 'comments.createdAt': -1 })
      .lean();

    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    // Add full URLs for media and profile pictures
    const postWithUrls = {
      ...post,
      mediaUrl: `${req.protocol}://${req.get('host')}${post.mediaUrl}`,
      ownerId: {
        ...post.ownerId,
        profilePicture: post.ownerId?.turf?.logo
          ? `${req.protocol}://${req.get('host')}${post.ownerId.turf.logo}`
          : null
      },
      comments: post.comments.map(comment => ({
        ...comment,
        userId: comment.userId ? {
          ...comment.userId,
          profilePicture: comment.userId.turf?.logo
            ? `${req.protocol}://${req.get('host')}${comment.userId.turf.logo}`
            : null
        } : null
      }))
    };

    res.json({
      success: true,
      post: postWithUrls
    });


  } catch (err) {
    console.error('Error getting post:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};


// Add comment to a post
exports.addComment = async (req, res) => {
  try {
    const { postId } = req.params;
    const { text } = req.body;
  const principal = req.principal;
  const userPhone = req.user.phone;


    if (!text || !text.trim()) {
      return res.status(400).json({ error: 'Comment text is required' });
    }


    // Find user by phone (could be Owner or User)
    let userId;
    if (principal) {
      userId = principal.id;
    } else {
      const owner = await Owner.findOne({ phone: userPhone });
      if (owner) userId = owner._id; else {
        const user = await require('../models/User').findOne({ phone: userPhone });
        if (user) userId = user._id;
      }
    }


    if (!userId) {
      return res.status(404).json({ error: 'User not found' });
    }


    const post = await Post.findById(postId);
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }


    // Add comment
    post.comments.push({
      userId: userId,
      text: text.trim(),
      createdAt: new Date()
    });


    await post.save();


    // Populate the new comment to return it
    await post.populate('comments.userId', 'username profilePicture');


    res.json({
      success: true,
      comment: post.comments[post.comments.length - 1]
    });


  } catch (err) {
    console.error('Error adding comment:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};


// Share post with followers
exports.sharePost = async (req, res) => {
  try {
    const { postId } = req.params;
    const { toUserIds } = req.body;
  const principal = req.principal;
  const userPhone = req.user.phone;


    if (!toUserIds || !Array.isArray(toUserIds) || toUserIds.length === 0) {
      return res.status(400).json({ error: 'Recipients are required' });
    }


    // Find user by phone (could be Owner or User)
    let fromUserId;
    let fromUser;
    if (principal) {
      fromUserId = principal.id;
      fromUser = principal.doc;
    } else {
      const owner = await Owner.findOne({ phone: userPhone });
      if (owner) { fromUserId = owner._id; fromUser = owner; } else {
        const user = await require('../models/User').findOne({ phone: userPhone });
        if (user) { fromUserId = user._id; fromUser = user; }
      }
    }


    if (!fromUserId) {
      return res.status(404).json({ error: 'User not found' });
    }


    const post = await Post.findById(postId).populate({
      path: 'ownerId',
      select: 'username profilePicture turf',
      populate: {
        path: 'turf',
        select: 'logo'
      }
    });
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }


    const Chat = require('../models/Chat');


    // Send the post to each selected follower via chat
    for (const toUserId of toUserIds) {
      try {
        // Find or create chat between sender and recipient
        let chat = await Chat.findOne({
          participants: { $all: [fromUserId, toUserId] }
        });


        if (!chat) {
          // Create new chat
          chat = new Chat({
            participants: [fromUserId, toUserId],
            messages: []
          });
        }


        // Create shared post message
        const sharedMessage = {
          sender: fromUserId,
          content: `Shared a post from ${post.ownerId?.username || 'Unknown User'}`,
          messageType: 'shared_post',
          sharedPost: postId,
          timestamp: new Date(),
          read: false
        };


        // Add message to chat
        chat.messages.push(sharedMessage);
       
        // Update last message
        chat.lastMessage = {
          content: sharedMessage.content,
          messageType: 'shared_post',
          sharedPost: postId,
          sender: fromUserId,
          timestamp: new Date()
        };
       
        chat.updatedAt = new Date();
        await chat.save();


      } catch (error) {
        console.error(`Error sharing with user ${toUserId}:`, error);
      }
    }


    res.json({
      success: true,
      message: 'Post shared successfully via chat'
    });


  } catch (err) {
    console.error('Error sharing post:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};




