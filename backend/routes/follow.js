const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Owner = require('../models/Owner');
const User = require('../models/User');
const authenticate = require('../middleware/authenticate');
const principalResolver = require('../middleware/principalResolver');

// Helper function to find owner by ownerId (custom string) or _id (MongoDB ObjectId)
const findOwnerById = async (id) => {
  if (mongoose.Types.ObjectId.isValid(id)) {
    return await Owner.findById(id);
  } else {
    return await Owner.findOne({ ownerId: id });
  }
};

// Follow/unfollow turf owner (for both users and owners)
// Protected: follow action derives follower from token (user or owner)
router.post('/:ownerId/follow', authenticate, principalResolver, async (req, res) => {
  try {
    const { ownerId } = req.params;
    // Derive follower identity from auth context
  if(!req.principal) return res.status(401).json({ error: 'Unauthorized' });

  const targetOwner = await findOwnerById(ownerId);
  const follower = req.principal.doc;

    console.log('Incoming follow request:', {
    ownerId,
    principal: req.principal,
  });

    if (!follower || !targetOwner) {
      return res.status(404).json({ error: 'User or Turf Owner not found' });
    }

    // Use MongoDB ObjectIds for the relationships
    const targetOwnerObjectId = targetOwner._id;
  const followerObjectId = follower._id;

    const isFollowing = follower.following.includes(targetOwnerObjectId);

    if (!isFollowing) {
      follower.following.push(targetOwnerObjectId);
      targetOwner.followers.push(followerObjectId);
      // Track follower type for polymorphic population
      if (targetOwner.followerTypes) {
        targetOwner.followerTypes.push(req.principal.type === 'owner' ? 'Owner' : 'User');
      }
     
      // Create follow notification
      if (!targetOwner.notifications) {
        targetOwner.notifications = [];
      }
      targetOwner.notifications.push({
        type: 'follow',
        fromUser: followerObjectId, // Use follower._id for valid ObjectId
        fromUsername: follower.username,
        message: `${follower.username} started following you`,
        createdAt: new Date(),
        read: false
      });
    }


    await follower.save();
    await targetOwner.save();


    return res.json({ success: true, following: !isFollowing });
  } catch (err) {
    console.error('Follow API error:', err);
    return res.status(500).json({ error: 'Server error' });
  }
});


// Unfollow
router.post('/:ownerId/unfollow', authenticate, principalResolver, async (req, res) => {
  try {
    const { ownerId } = req.params;
  if(!req.principal) return res.status(401).json({ error: 'Unauthorized' });

  const targetOwner = await findOwnerById(ownerId);
  const follower = req.principal.doc;

    if (!follower || !targetOwner) {
      return res.status(404).json({ error: 'User or Turf Owner not found' });
    }

    // Use MongoDB ObjectIds for the relationships
    const targetOwnerObjectId = targetOwner._id;
    const followerObjectId = follower._id;

    // Remove followerType at same index before pulling
    if (targetOwner.followerTypes) {
      const idx = targetOwner.followers.indexOf(followerObjectId);
      if (idx !== -1) targetOwner.followerTypes.splice(idx, 1);
    }
    follower.following.pull(targetOwnerObjectId);
    targetOwner.followers.pull(followerObjectId);


    await follower.save();
    await targetOwner.save();


    return res.json({ success: true, following: false });
  } catch (err) {
    console.error('Unfollow API error:', err);
    return res.status(500).json({ error: 'Server error' });
  }
});


// Check follow status
router.get('/:ownerId/status', authenticate, principalResolver, async (req, res) => {
  try {
    const { ownerId } = req.params;
  if(!req.principal) return res.status(401).json({ error: 'Unauthorized' });

  const targetOwner = await findOwnerById(ownerId);
  const follower = req.principal.doc;
   
    if (!follower || !targetOwner) {
      return res.status(404).json({ error: 'User or Owner not found' });
    }

    const isFollowing = follower.following.includes(targetOwner._id);
   
    return res.json({ isFollowing });
  } catch (err) {
    console.error('Follow status API error:', err);
    return res.status(500).json({ error: 'Server error' });
  }
});


// Get notifications for an owner
router.get('/:ownerId/notifications', authenticate, principalResolver, async (req, res) => {
  try {
    const { ownerId } = req.params;
    const owner = await findOwnerById(ownerId);
    if (!owner) {
      return res.status(404).json({ error: 'Owner not found' });
    }
    // Only the owner themself can view their notifications
    if (req.auth?.ownerId !== owner.ownerId && req.auth?.ownerId !== owner._id.toString()) {
      return res.status(403).json({ error: 'Forbidden' });
    }


    const notifications = owner.notifications || [];
    // Sort by most recent first
    notifications.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
   
    return res.json({ notifications });
  } catch (err) {
    console.error('Notifications API error:', err);
    return res.status(500).json({ error: 'Server error' });
  }
});


// Mark notification as read
router.patch('/:ownerId/notifications/:notificationId/read', authenticate, principalResolver, async (req, res) => {
  try {
    const { ownerId, notificationId } = req.params;
    const owner = await findOwnerById(ownerId);
    if (!owner) {
      return res.status(404).json({ error: 'Owner not found' });
    }
    if (req.auth?.ownerId !== owner.ownerId && req.auth?.ownerId !== owner._id.toString()) {
      return res.status(403).json({ error: 'Forbidden' });
    }


    const notification = owner.notifications.id(notificationId);
    if (notification) {
      notification.read = true;
      await owner.save();
    }
   
    return res.json({ success: true });
  } catch (err) {
    console.error('Mark notification read API error:', err);
    return res.status(500).json({ error: 'Server error' });
  }
});


// Test endpoint to simulate follow (for testing only)
router.post('/test/:ownerId/add-follower/:followerId', async (req, res) => {
  try {
    const { ownerId, followerId } = req.params;
   
    const owner = await Owner.findById(ownerId);
    const follower = await Owner.findById(followerId);
   
    if (!owner || !follower) {
      return res.status(404).json({ error: 'Owner not found' });
    }
   
    if (!owner.followers.includes(followerId)) {
      owner.followers.push(followerId);
      await owner.save();
    }
   
    if (!follower.following.includes(ownerId)) {
      follower.following.push(ownerId);
      await follower.save();
    }
   
    return res.json({ success: true, message: 'Follower added for testing' });
  } catch (err) {
    console.error('Test add follower error:', err);
    return res.status(500).json({ error: 'Server error' });
  }
});


// Debug endpoint to check owner data
router.get('/debug/:ownerId', async (req, res) => {
  try {
    const { ownerId } = req.params;
   
    const owner = await Owner.findById(ownerId)
      .populate('followers', '_id username turfName phone verified')
      .populate('following', '_id username turfName');
   
    if (!owner) {
      return res.status(404).json({ error: 'Owner not found' });
    }
   
    return res.json({
      _id: owner._id,
      username: owner.username,
      turfName: owner.turfName,
      followersCount: owner.followers.length,
      followingCount: owner.following.length,
      followers: owner.followers,
      following: owner.following
    });
  } catch (err) {
    console.error('Debug error:', err);
    return res.status(500).json({ error: 'Server error' });
  }
});


// Get followers for a user (for sharing posts)
router.get('/:userId/followers', async (req, res) => {
  try {
    const { userId } = req.params;
    console.log('Getting followers for user:', userId);
   
    // Find user by ID (could be Owner or User)
    let user = await findOwnerById(userId);
    if (user) {
      user = await Owner.findById(user._id)
        .populate({
          path: 'followers',
          model: 'Owner', // Explicitly specify model
          select: '_id username turfName phone verified',
          populate: {
            path: 'turf',
            select: 'logo'
          }
        });
    }
   
    if (!user) {
      user = await User.findById(userId).populate({
        path: 'followers',
        model: 'User',
        select: '_id username profilePicture phone verified'
      });
    }
   
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }


    console.log('Found user with followers:', user.followers?.length || 0);


    // Add profile pictures for Owner followers (from turf logo)
    const followersWithPics = (user.followers || []).map(follower => {
      if (!follower) return null;
     
      // Handle both Owner and User followers
      const profilePicture = follower.turf?.logo
        ? `${req.protocol}://${req.get('host')}${follower.turf.logo}`
        : follower.profilePicture || null;
       
      return {
        _id: follower._id,
        username: follower.username || 'Unknown User',
        turfName: follower.turfName || null,
        profilePicture: profilePicture,
        phone: follower.phone,
        verified: follower.verified || false
      };
    }).filter(Boolean); // Remove null entries
   
    console.log('Processed followers:', followersWithPics);
   
    return res.json({
      success: true,
      followers: followersWithPics
    });
  } catch (err) {
    console.error('Get followers error:', err);
    return res.status(500).json({ error: 'Server error' });
  }
});


// Get following list for a user
router.get('/:userId/following', async (req, res) => {
  try {
    const { userId } = req.params;
    console.log('Getting following for user:', userId);
   
    // Find user by ID (could be Owner or User)
    let user = await findOwnerById(userId);
    if (user) {
      user = await Owner.findById(user._id)
        .populate({
          path: 'following',
          model: 'Owner', // Explicitly specify model
          select: '_id username turfName phone verified',
          populate: {
            path: 'turf',
            select: 'logo'
          }
        });
    }
   
    if (!user) {
      user = await User.findById(userId).populate({
        path: 'following',
        model: 'User',
        select: '_id username profilePicture phone verified'
      });
    }
   
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }


    console.log('Found user with following:', user.following?.length || 0);


    // Add profile pictures for Owner following (from turf logo)
    const followingWithPics = (user.following || []).map(followingUser => {
      if (!followingUser) return null;
     
      // Handle both Owner and User following
      const profilePicture = followingUser.turf?.logo
        ? `${req.protocol}://${req.get('host')}${followingUser.turf.logo}`
        : followingUser.profilePicture || null;
       
      return {
        _id: followingUser._id,
        username: followingUser.username || 'Unknown User',
        turfName: followingUser.turfName || null,
        profilePicture: profilePicture,
        phone: followingUser.phone,
        verified: followingUser.verified || false
      };
    }).filter(Boolean); // Remove null entries
   
    console.log('Processed following:', followingWithPics);
   
    return res.json({
      success: true,
      following: followingWithPics
    });
  } catch (err) {
    console.error('Get following error:', err);
    return res.status(500).json({ error: 'Server error' });
  }
});


module.exports = router;
