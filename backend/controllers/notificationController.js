const Notification = require('../models/Notification');
const User = require('../models/User');
const Userpost = require('../models/UserPost');

// Get all notifications for a user
exports.getNotifications = async (req, res) => {
  const { limit = 10, skip = 0 } = req.query; // Added pagination defaults
  try {
    const userId = req.userId;
    const currentUser = await User.findOne({ userId });

    // Fetch notifications for the current user
    const notifications = await Notification.find({ user: currentUser._id })
      .populate('post', 'imageUrl caption')
      .populate('community', 'communityId name')
      .populate('fromUser', 'userId username')
      .populate('invite', '_id status')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip(parseInt(skip));

    res.json({ success: true, notifications });
  } catch (err) {
    console.error('Error fetching notifications:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Get unread notification count
exports.getUnreadCount = async (req, res) => {
  try {
    const userId = req.userId;
    const currentUser = await User.findOne({ userId });

    const unreadCount = await Notification.countDocuments({ 
      user: currentUser._id, 
      read: false 
    });

    res.json({ success: true, unreadCount });
  } catch (err) {
    console.error('Error fetching unread count:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Mark all notifications as read when viewing notification panel
exports.markAllAsRead = async (req, res) => {
  try {
    const userId = req.userId;
    const currentUser = await User.findOne({ userId });

    await Notification.updateMany(
      { user: currentUser._id, read: false },
      { read: true }
    );

    res.json({ success: true, message: 'All notifications marked as read' });
  } catch (err) {
    console.error('Error marking all as read:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Mark a notification as read
exports.markAsRead = async (req, res) => {
  try {
    const notificationId = req.params.notificationId;

    const notification = await Notification.findById(notificationId);
    if (!notification) return res.status(404).json({ error: 'Notification not found' });

    notification.read = true;
    await notification.save();

    res.json({ success: true, message: 'Notification marked as read' });
  } catch (err) {
    console.error('Error marking notification as read:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};
