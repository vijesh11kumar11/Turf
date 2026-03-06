const User = require('../models/User');
const Owner = require('../models/Owner');
const Notification = require('../models/Notification');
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
        userId: user.userId, // Include the userId in response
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

// Connect with another user
exports.connectUser = async (req, res) => {
  try {
    const currentUserId = req.userId; // Current user's custom userId from JWT
    const { targetUserId } = req.body; // Target user's custom userId

    console.log('Connect User Request:');
    console.log('- Current User ID:', currentUserId);
    console.log('- Target User ID:', targetUserId);

    // Find users by custom userId field
    const currentUser = await User.findOne({ userId: currentUserId });
    const targetUser = await User.findOne({ userId: targetUserId });

    if (!currentUser || !targetUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Check if current user is already connected to target user (ObjectId equality)
    const isAlreadyConnected = currentUser.connectedUsers.some(
      (id) => id.toString() === targetUser._id.toString()
    );

    if (isAlreadyConnected) {
      // If already connected, disconnect them
      currentUser.connectedUsers.pull(targetUser._id);
      await currentUser.save();

      // Create disconnect notification for target user
      await Notification.create({
        user: targetUser._id,
        message: `${currentUser.username} has disconnected from you`,
        post: null // No post associated with connection notifications
      });

      return res.json({ 
        success: true, 
        message: `Disconnected from ${targetUser.username}`,
        action: 'disconnected'
      });
    } else {
      // If not connected, connect them
      currentUser.connectedUsers.push(targetUser._id);
      await currentUser.save();

      // Check if target user is also connected to current user (mutual connection = turfmate)
      const isTargetConnectedToCurrent = targetUser.connectedUsers.some(
        (id) => id.toString() === currentUser._id.toString()
      );

      if (isTargetConnectedToCurrent) {
        // Both are now connected = Turfmates! 🎉
        // Create turfmate notification for both users
        await Notification.create({
          user: targetUser._id,
          message: `🎉 Hurray! You and ${currentUser.username} are now Turfmates!`,
          post: null
        });

        await Notification.create({
          user: currentUser._id,
          message: `🎉 Hurray! You and ${targetUser.username} are now Turfmates!`,
          post: null
        });
      } else {
        // Regular connection notification
        await Notification.create({
          user: targetUser._id,
          message: `${currentUser.username} has connected with you`,
          post: null
        });
      }

      return res.json({ 
        success: true, 
        message: `Successfully connected to ${targetUser.username}`,
        action: 'connected'
      });
    }

  } catch (err) {
    console.error('Error connecting users:', err);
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

// Check connection status between current user and target user
exports.getConnectionStatus = async (req, res) => {
  try {
    const currentUserId = req.userId; // Current user's custom userId from JWT
    const { targetUserId } = req.params; // Target user's custom userId

    console.log('Get Connection Status Request:');
    console.log('- Current User ID:', currentUserId);
    console.log('- Target User ID:', targetUserId);

    // Validate targetUserId
    if (!targetUserId || targetUserId === 'undefined') {
      console.log('- Error: Invalid target user ID');
      return res.status(400).json({ error: 'Invalid target user ID' });
    }

    // Find users by custom userId field
    const currentUser = await User.findOne({ userId: currentUserId }).populate('connectedUsers');
    const targetUser = await User.findOne({ userId: targetUserId }).populate('connectedUsers');

    if (!currentUser || !targetUser) {
      console.log('- Error: User not found - Current:', !!currentUser, 'Target:', !!targetUser);
      return res.status(404).json({ error: 'User not found' });
    }

    // Check if current user is connected to target user
    const isCurrentConnectedToTarget = currentUser.connectedUsers.some(
      user => user._id.toString() === targetUser._id.toString()
    );

    // Check if target user is connected to current user
    const isTargetConnectedToCurrent = targetUser.connectedUsers.some(
      user => user._id.toString() === currentUser._id.toString()
    );

    // Determine relationship status
    let status = 'not_connected';
    if (isCurrentConnectedToTarget && isTargetConnectedToCurrent) {
      status = 'turfmate'; // Both connected to each other
    } else if (isCurrentConnectedToTarget) {
      status = 'connected'; // Current user connected to target
    }

    console.log('- Connection Status Result:');
    console.log('  - Status:', status);
    console.log('  - Current -> Target:', isCurrentConnectedToTarget);
    console.log('  - Target -> Current:', isTargetConnectedToCurrent);

    res.json({
      success: true,
      status,
      isCurrentConnectedToTarget,
      isTargetConnectedToCurrent
    });

  } catch (err) {
    console.error('Error getting connection status:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};


// Search users by username, including connected users and turfmates (mutual connections)
const sanitizeQuery = (query) => {
  if (!query || typeof query !== 'string') return '';
  return query.trim().slice(0, 50); // Limit length to 50 characters
};

exports.searchUsers = async (req, res) => {
  try {
    const query = sanitizeQuery(req.query.query); // Username query
    const userId = req.userId; // Current user's custom userId from JWT

    if (!query) {
      return res.json({ success: true, users: [], connectedUsers: [], turfmates: [] });
    }

    const users = await User.find({
      username: { $regex: query, $options: 'i' }
    }).select('userId username profilePhoto connectedUsers');

    const currentUser = await User.findOne({ userId })
      .select('_id connectedUsers')
      .populate('connectedUsers', '_id');

    if (!currentUser) {
      return res.json({ success: true, users, connectedUsers: [], turfmates: [] });
    }

    const currentUserIdObj = currentUser._id.toString();

    const connectedUsers = users.filter(u =>
      currentUser.connectedUsers.some(cu => cu._id.toString() === u._id.toString())
    );

    const turfmates = users.filter(u => {
      const uConnected = (u.connectedUsers || []).map(id => id.toString());
      const currentHasU = currentUser.connectedUsers.some(cu => cu._id.toString() === u._id.toString());
      const uHasCurrent = uConnected.includes(currentUserIdObj);
      return currentHasU && uHasCurrent;
    });

    return res.json({ success: true, users, connectedUsers, turfmates });
  } catch (err) {
    console.error('Error searching users:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};


// Get connected users for current user (for sharing posts)
exports.getConnectedUsers = async (req, res) => {
  try {
    const currentUserId = req.userId; // custom userId from JWT

    console.log('Get Connected Users Request for user:', currentUserId);

    // Find current user and populate connected users
    const currentUser = await User.findOne({ userId: currentUserId }).populate('connectedUsers', 'userId username profilePhoto');

    if (!currentUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Get users who are connected to current user (both directions)
    const allUsers = await User.find({ userId: { $ne: currentUserId } }).select('userId username profilePhoto connectedUsers');
    
    const shareableUsers = [];
    
    for (const user of allUsers) {
      // Check if current user is connected to this user
      const isCurrentConnectedToUser = currentUser.connectedUsers.some(
        connectedUser => connectedUser._id.toString() === user._id.toString()
      );
      
      // Check if this user is connected to current user
      const isUserConnectedToCurrent = user.connectedUsers.includes(currentUser._id);
      
      // They can share if either is connected to the other (turfmates)
      if (isCurrentConnectedToUser || isUserConnectedToCurrent) {
        shareableUsers.push({
          userId: user.userId,
          username: user.username,
          profilePhoto: user.profilePhoto
        });
      }
    }

    console.log(`Found ${shareableUsers.length} users to share posts with`);
    res.json({ success: true, users: shareableUsers });
  } catch (err) {
    console.error('Error getting connected users:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Get all users (for connections display)
exports.getAllUsers = async (req, res) => {
  try {
    const currentUserId = req.userId; // custom userId from JWT

    console.log('Get All Users Request for user:', currentUserId);

    // Get all users except current user
    const users = await User.find({ userId: { $ne: currentUserId } }).select('userId username profilePhoto connectedUsers');

    const userList = users.map(user => ({
      userId: user.userId,
      username: user.username,
      profilePhoto: user.profilePhoto
    }));

    console.log(`Found ${userList.length} users`);
    console.log('Sample users:', userList.slice(0, 3).map(u => ({ userId: u.userId, username: u.username })));
    
    res.json({ success: true, users: userList });
  } catch (err) {
    console.error('Error getting all users:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Get connections for a specific user (for viewing other user's profiles)
exports.getUserConnections = async (req, res) => {
  try {
    const { targetUserId } = req.params; // The user whose connections we want to see
    const currentUserId = req.userId; // Current user from JWT

    console.log('Get User Connections Request:');
    console.log('- Target User ID:', targetUserId);
    console.log('- Current User ID:', currentUserId);

    // Validate targetUserId
    if (!targetUserId || targetUserId === 'undefined') {
      return res.status(400).json({ error: 'Invalid target user ID' });
    }

    // Find the target user
    const targetUser = await User.findOne({ userId: targetUserId }).populate('connectedUsers');
    if (!targetUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Get all users to categorize connections
    const allUsers = await User.find({ userId: { $ne: targetUserId } }).select('userId username profilePhoto connectedUsers');

    const myConnectionsList = []; // Users that target user connected to
    const connectorsList = []; // Users that connected to target user
    const turfmatesList = []; // Users with mutual connections with target user

    for (const user of allUsers) {
      if (!user.userId) continue;

      // Check if target user is connected to this user
      const isTargetConnectedToUser = targetUser.connectedUsers.some(
        connectedUser => connectedUser._id.toString() === user._id.toString()
      );

      // Check if this user is connected to target user
      const isUserConnectedToTarget = user.connectedUsers.some(
        connectedUser => connectedUser._id.toString() === targetUser._id.toString()
      );

      if (isTargetConnectedToUser && isUserConnectedToTarget) {
        // Mutual connection = Turfmate
        turfmatesList.push({
          userId: user.userId,
          username: user.username,
          profilePhoto: user.profilePhoto
        });
      } else if (isTargetConnectedToUser) {
        // Target connected to user = My Connection
        myConnectionsList.push({
          userId: user.userId,
          username: user.username,
          profilePhoto: user.profilePhoto
        });
      } else if (isUserConnectedToTarget) {
        // User connected to target = Connector
        connectorsList.push({
          userId: user.userId,
          username: user.username,
          profilePhoto: user.profilePhoto
        });
      }
    }

    console.log('Connection counts for user', targetUserId);
    console.log('- My Connections:', myConnectionsList.length);
    console.log('- Connectors:', connectorsList.length);
    console.log('- Turfmates:', turfmatesList.length);

    res.json({
      success: true,
      myConnections: myConnectionsList,
      connectors: connectorsList,
      turfmates: turfmatesList
    });

  } catch (err) {
    console.error('Error getting user connections:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Update location for user or owner (used by mandatory location modal)
exports.getLocation = async (req, res) => {
  try {
    const role = req.auth?.role;
    if (role === 'owner') {
      const ownerId = req.auth?.ownerId;
      const owner = await Owner.findOne({ ownerId }).select('location');
      return res.json({ success: true, location: owner?.location || '' });
    } else {
      const userId = req.userId;
      const user = await User.findOne({ userId }).select('location');
      return res.json({ success: true, location: user?.location || '' });
    }
  } catch (err) {
    console.error('Error getting location:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

exports.updateLocation = async (req, res) => {
  try {
    const { location } = req.body;
    if (!location || typeof location !== 'string' || !location.trim()) {
      return res.status(400).json({ error: 'Location is required' });
    }
    const city = location.trim();
    const role = req.auth?.role;

    if (role === 'owner') {
      const ownerId = req.auth?.ownerId;
      const owner = await Owner.findOneAndUpdate(
        { ownerId },
        { location: city },
        { new: true }
      );
      if (!owner) return res.status(404).json({ error: 'Owner not found' });
      return res.json({ success: true, location: owner.location });
    } else {
      const userId = req.userId;
      const user = await User.findOneAndUpdate(
        { userId },
        { location: city },
        { new: true }
      );
      if (!user) return res.status(404).json({ error: 'User not found' });
      return res.json({ success: true, location: user.location });
    }
  } catch (err) {
    console.error('Error updating location:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};
