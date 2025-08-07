const express = require('express');
const router = express.Router();


const multer = require('multer');
const path = require('path');
const mongoose = require('mongoose'); // ✅ Required for ObjectId validation


const Turf = require('../models/Turf');
const Owner = require('../models/Owner');
const postController = require('../controllers/postController');
const authenticate = require('../middleware/authenticate');


// Setup logo image upload (jpeg/png only)
const logoStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, 'uploads/'),
  filename: (req, file, cb) =>
    cb(null, `logo-${Date.now()}${path.extname(file.originalname)}`),
});


const logoUpload = multer({
  storage: logoStorage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image files allowed'), false);
  },
});


// Setup post media upload (images and videos)
const postStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    console.log('📁 Multer destination called for file:', file.originalname);
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    console.log('📝 Multer filename called for file:', file.originalname);
    const ext = path.extname(file.originalname);
    const name = path.basename(file.originalname, ext).replace(/\s+/g, '_').replace(/[^\w\-]/g, '');
    const filename = `post-${name}-${Date.now()}${ext}`;
    console.log('📝 Generated filename:', filename);
    cb(null, filename);
  },
});


const postUpload = multer({
  storage: postStorage,
  fileFilter: (req, file, cb) => {
    console.log('🔍 Multer fileFilter called:', {
      fieldname: file.fieldname,
      originalname: file.originalname,
      mimetype: file.mimetype
    });
   
    if (file.mimetype.startsWith('image/') || file.mimetype.startsWith('video/')) {
      console.log('✅ File type accepted');
      cb(null, true);
    } else {
      console.log('❌ File type rejected');
      cb(new Error('Only image and video files allowed'), false);
    }
  },
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit for videos
  },
});


// GET /turf/:ownerId/profile ✅
router.get('/:ownerId/profile', async (req, res) => {
  const { ownerId } = req.params;

  try {
    // Look for owner by ownerId (custom string) or by MongoDB _id (fallback)
    let owner;
    if (mongoose.Types.ObjectId.isValid(ownerId)) {
      // Try MongoDB ObjectId first (legacy support)
      owner = await Owner.findById(ownerId).populate('turf').lean();
    } else {
      // Try custom ownerId field (new format)
      owner = await Owner.findOne({ ownerId }).populate('turf').lean();
    }
    
    if (!owner) return res.status(404).json({ error: 'Owner not found' });


    const profile = {
      turfName: owner.turfName,
      logo: owner.turf?.logo ? `${req.protocol}://${req.get('host')}${owner.turf.logo}` : '',
      location: owner.address,
      timings: owner.turf?.timings || '9AM - 9PM',
      facilities: owner.turf?.facilities || ['5v5', 'Drinking Water'],
      bio: owner.turf?.bio || '',
      isVerified: owner.verified,
      followers: owner.followers?.length || 0,
      following: owner.following?.length || 0,
      posts: owner.turf?.images || [],
      isOwnProfile: true,
    };


    res.json(profile);
  } catch (err) {
    console.error('Profile fetch error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});


// PATCH /turf/:ownerId/update ✅
router.patch('/:ownerId/update', logoUpload.single('logo'), async (req, res) => {
  try {
    const { ownerId } = req.params;
    const { turfName, location, timings, facilities, bio } = req.body;

    // Look for owner by ownerId (custom string) or by MongoDB _id (fallback)
    let owner;
    if (mongoose.Types.ObjectId.isValid(ownerId)) {
      owner = await Owner.findById(ownerId);
    } else {
      owner = await Owner.findOne({ ownerId });
    }
    
    if (!owner) return res.status(404).json({ error: 'Owner not found' });


    // Create turf if doesn't exist yet
    let turf = await Turf.findById(owner.turf);
    if (!turf) {
      turf = new Turf({ turfName: owner.turfName });
    }


    if (turfName) turf.turfName = turfName;
    if (location) turf.location = location;
    if (timings) turf.timings = timings;
    if (bio) turf.bio = bio;


    if (facilities) {
      try {
        turf.facilities = JSON.parse(facilities); // Expecting array in JSON string
      } catch {
        turf.facilities = facilities.split(',').map(f => f.trim());
      }
    }


    if (req.file) {
      turf.logo = `/uploads/${req.file.filename}`;
    }


    await turf.save();


    // Link turf to owner if not linked
    if (!owner.turf) {
      owner.turf = turf._id;
      await owner.save();
    }


    res.json({ success: true, turf }); // Ensure logo field is included in response
  } catch (err) {
    console.error('Turf update error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});


// POST /turf/upload-post - Upload a new post
router.post('/upload-post',
  (req, res, next) => {
    console.log('🚀 POST /turf/upload-post called');
    console.log('Headers:', req.headers);
    console.log('Content-Type:', req.get('Content-Type'));
    next();
  },
  authenticate,
  postUpload.fields([
    { name: 'media', maxCount: 1 },
    { name: 'image', maxCount: 1 }
  ]),
  postController.uploadPost
);


// GET /turf/:ownerId/posts - Get posts for a specific turf/owner
router.get('/:ownerId/posts', postController.getTurfPosts);


// GET /turf/posts/:postId - Get a single post by ID
router.get('/posts/:postId', authenticate, postController.getPost);


// DELETE /turf/posts/:postId - Delete a post
router.delete('/posts/:postId', authenticate, postController.deletePost);


// POST /turf/posts/:postId/like - Like/Unlike a post
router.post('/posts/:postId/like', authenticate, postController.toggleLike);


// POST /turf/posts/:postId/comment - Add comment to a post
router.post('/posts/:postId/comment', authenticate, postController.addComment);


// POST /turf/posts/:postId/share - Share a post with followers
router.post('/posts/:postId/share', authenticate, postController.sharePost);

// GET /turf/feed - Get all turf posts for feed
router.get('/feed', async (req, res) => {
  try {
    const Post = require('../models/Post');
    
    const posts = await Post.find({})
      .populate({
        path: 'ownerId',
        select: 'username turfName logo verified'
      })
      .sort({ createdAt: -1 })
      .limit(20);

    res.json({ 
      success: true, 
      posts: posts || [] 
    });
  } catch (error) {
    console.error('Error fetching turf feed:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch turf feed' 
    });
  }
});

module.exports = router;