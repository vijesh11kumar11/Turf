// const express = require('express');
// const router = express.Router();
// const Turf = require('../models/Turf');
// const Owner = require('../models/Owner');

// // GET /turf/:ownerId/profile
// router.get('/:ownerId/profile', async (req, res) => {
//   try {
//     const { ownerId } = req.params;

//     const owner = await Owner.findById(ownerId)
//       .populate('turf') // Optional, if you link turf in future
//       .lean();

//     if (!owner) {
//       return res.status(404).json({ error: 'Owner not found' });
//     }

//     // Mock profile data for now (no posts/follow yet)
//     const profile = {
//       turfName: owner.turfName,
//       logo: '', // You can later add turf.logo or profile pic here
//       location: owner.address,
//       timings: '9AM - 9PM', // default/mock
//       facilities: ['5v5', 'Drinking Water'], // mock
//       isVerified: owner.verified,
//       followers: owner.followers?.length || 0, 
//       following: owner.following?.length || 0,
//       posts: [], // later add if needed
//       isOwnProfile: true,
//     };

//     res.json(profile);
//   } catch (err) {
//     console.error('Profile fetch error:', err);
//     res.status(500).json({ error: 'Server error' });
//   }
// });

// module.exports = router;
const express = require('express');
const router = express.Router();

const multer = require('multer');
const path = require('path');
const mongoose = require('mongoose'); // ✅ Required for ObjectId validation

const Turf = require('../models/Turf');
const Owner = require('../models/Owner');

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

// GET /turf/:ownerId/profile ✅
router.get('/:ownerId/profile', async (req, res) => {
  const { ownerId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(ownerId)) {
    return res.status(400).json({ error: 'Invalid ownerId' });
  }

  try {
    const owner = await Owner.findById(ownerId).populate('turf').lean();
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

    const owner = await Owner.findById(ownerId);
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

    res.json({ success: true, turf });
  } catch (err) {
    console.error('Turf update error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
