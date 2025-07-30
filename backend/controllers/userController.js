const User = require('../models/User');
const path = require('path');
const fs = require('fs');

// Get user profile
exports.getProfile = async (req, res) => {
  try {
    const userId = req.userId; // This is the custom userId from JWT

    console.log('Get Profile Request:');
    console.log('- User ID:', userId);

    // Find the user by custom userId field, not MongoDB _id
    const user = await User.findOne({ userId: userId });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const responseData = {
      success: true,
      user: {
        username: user.username,
        bio: user.bio || '',
        profilePhoto: user.profilePhoto || '',
      },
    };

    console.log('- Sending profile data:', responseData);
    res.json(responseData);
  } catch (err) {
    console.error('Error getting profile:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Update user profile
exports.updateProfile = async (req, res) => {
  try {
    const { bio } = req.body;
    const userId = req.userId; // This is the custom userId from JWT

    console.log('Update Profile Request:');
    console.log('- Bio:', bio);
    console.log('- File uploaded:', req.file ? 'Yes' : 'No');
    console.log('- User ID:', userId);

    // Find the user by custom userId field, not MongoDB _id
    const user = await User.findOne({ userId: userId });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    console.log('- Current user photo:', user.profilePhoto);
    console.log('- Current user bio:', user.bio);

    // Update bio
    if (bio !== undefined) {
      user.bio = bio;
      console.log('- Updated bio to:', bio);
    }

    // Handle profile photo update
    if (req.file) {
      const profilePhotoPath = `/uploads/${req.file.filename}`;
      user.profilePhoto = profilePhotoPath;
      console.log('- Updated photo to:', profilePhotoPath);
    }

    // Save updated user profile
    await user.save();
    console.log('- User saved successfully');

    const responseData = {
      success: true,
      message: 'Profile updated successfully',
      user: {
        username: user.username,
        bio: user.bio,
        profilePhoto: user.profilePhoto, // Include the updated profile photo URL
      },
    };

    console.log('- Sending response:', responseData);
    res.json(responseData);
  } catch (err) {
    console.error('Error updating profile:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Get another user's profile (view-only)
exports.getUserProfileById = async (req, res) => {
  try {
    const { userId } = req.params;

    console.log('Get User Profile by ID Request:');
    console.log('- Target User ID:', userId);

    // Find the user by custom userId field
    const user = await User.findOne({ userId: userId });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const responseData = {
      success: true,
      user: {
        userId: user.userId,
        username: user.username,
        bio: user.bio || '',
        profilePhoto: user.profilePhoto || '',
        // Don't include sensitive data like email, password, etc.
      },
    };

    console.log('- Sending user profile data:', responseData);
    res.json(responseData);
  } catch (err) {
    console.error('Error getting user profile:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};
