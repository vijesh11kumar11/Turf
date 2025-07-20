const express = require('express');
const router = express.Router();
const Owner = require('../models/Owner');
const User = require('../models/User');
const { verifyToken } = require('../middleware/auth'); // ⬅️ make sure this exists

// Follow/unfollow turf owner
router.post('/:ownerId/follow', verifyToken, async (req, res) => {
  try {
    const { ownerId } = req.params;
    const currentUserId = req.userId; // set by verifyToken

    const user = await User.findById(currentUserId);
    const owner = await Owner.findById(ownerId);

    if (!user || !owner) {
      return res.status(404).json({ error: 'User or Turf Owner not found' });
    }

    const isFollowing = user.following.includes(ownerId);

    if (isFollowing) {
      // 🔁 Unfollow
      user.following.pull(ownerId);
      owner.followers.pull(user._id);
    } else {
      // ✅ Follow
      user.following.push(ownerId);
      owner.followers.push(user._id);
    }

    await user.save();
    await owner.save();

    return res.json({ success: true, following: !isFollowing });
  } catch (err) {
    console.error('Follow API error:', err);
    return res.status(500).json({ error: 'Server error' });
  }
});
module.exports = router;