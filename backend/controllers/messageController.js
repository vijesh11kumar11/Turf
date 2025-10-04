const Message = require('../models/Message');
const User = require('../models/User');
const Userpost = require('../models/UserPost');
const Notification = require('../models/Notification');

// Check if two users can chat (connected or turfmates)
const canUsersChat = async (currentUserId, targetUserId) => {
  try {
    const currentUser = await User.findOne({ userId: currentUserId }).populate('connectedUsers');
    const targetUser = await User.findOne({ userId: targetUserId }).populate('connectedUsers');

    if (!currentUser || !targetUser) {
      return false;
    }

    // Check if current user is connected to target user
    const isCurrentConnectedToTarget = currentUser.connectedUsers.some(
      user => user._id.toString() === targetUser._id.toString()
    );

    // Check if target user is connected to current user
    const isTargetConnectedToCurrent = targetUser.connectedUsers.some(
      user => user._id.toString() === currentUser._id.toString()
    );

    // They can chat if either is connected to the other (or both = turfmates)
    return isCurrentConnectedToTarget || isTargetConnectedToCurrent;
  } catch (error) {
    console.error('Error checking if users can chat:', error);
    return false;
  }
};

// Send a message from one user to another
exports.sendMessage = async (req, res) => {
  const { receiverUserId, message } = req.body; // receiverUserId is custom userId
  const senderUserId = req.userId; // custom userId from JWT

  try {
    if(process.env.NODE_ENV !== 'test'){
      console.log('Send Message Request:');
      console.log('- Sender ID:', senderUserId);
      console.log('- Receiver ID:', receiverUserId);
      console.log('- Message:', message);
    }

    // Check if users can chat
    const canChat = await canUsersChat(senderUserId, receiverUserId);
    if (!canChat) {
      return res.status(403).json({ error: 'You cannot send messages to this user. You need to be connected first.' });
    }

    // Find users by custom userId
    const sender = await User.findOne({ userId: senderUserId });
    const receiver = await User.findOne({ userId: receiverUserId });

    if (!sender || !receiver) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Create new message
    const newMessage = new Message({
      sender: sender._id, // Use MongoDB _id for internal relations
      receiver: receiver._id,
      message,
      isRead: false
    });

    await newMessage.save();

    // Create notification for receiver (generic type)
    try {
      await Notification.create({
        user: receiver._id,
        fromUser: sender._id,
        type: 'generic',
        message: `${sender.username} sent you a message`,
        post: null,
      });
    } catch (nerr) {
      console.error('Failed to create message notification:', nerr.message);
    }

  if(process.env.NODE_ENV !== 'test') console.log('Message sent successfully');
    res.json({ success: true, message: 'Message sent successfully' });
  } catch (err) {
    console.error('Error sending message:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Get messages between two users
exports.getMessages = async (req, res) => {
  const { receiverUserId } = req.params; // receiverUserId is custom userId
  const senderUserId = req.userId; // custom userId from JWT
  const { limit = 50, skip = 0 } = req.query; // Show more by default so latest messages appear

  try {
    if(process.env.NODE_ENV !== 'test'){
      console.log('Get Messages Request:');
      console.log('- Current User ID:', senderUserId);
      console.log('- Chat with User ID:', receiverUserId);
    }

    // Check if users can chat
    const canChat = await canUsersChat(senderUserId, receiverUserId);
    if (!canChat) {
      return res.status(403).json({ error: 'You cannot view messages with this user. You need to be connected first.' });
    }

    // Find users by custom userId
    const sender = await User.findOne({ userId: senderUserId });
    const receiver = await User.findOne({ userId: receiverUserId });

    if (!sender || !receiver) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Fetch recent messages between the users (newest first)
    const recent = await Message.find({
      $or: [
        { sender: sender._id, receiver: receiver._id },
        { sender: receiver._id, receiver: sender._id },
      ],
    }).populate('sender receiver', 'userId username profilePhoto')
      .populate({
        path: 'sharedPost',
        populate: {
          path: 'user',
          select: 'userId username profilePhoto'
        }
      })
  .sort({ createdAt: -1, _id: -1 })
      .limit(parseInt(limit))
      .skip(parseInt(skip));
    // Return in chronological order for the UI
    const messages = recent.reverse();

    // Diagnostics: count media & shared post messages
    const mediaCount = messages.filter(m => m.messageType === 'media').length;
    const postCount = messages.filter(m => m.messageType === 'sharedPost').length;
    if(process.env.NODE_ENV !== 'test'){
      console.log('[diag:getMessages] total=%d media=%d sharedPost=%d oldest=%s newest=%s',
        messages.length,
        mediaCount,
        postCount,
        messages[0]?.createdAt?.toISOString?.() || 'n/a',
        messages[messages.length-1]?.createdAt?.toISOString?.() || 'n/a'
      );
    }

    // Mark messages as read (messages sent to current user)
    await Message.updateMany(
      { sender: receiver._id, receiver: sender._id, isRead: false },
      { isRead: true }
    );

  if(process.env.NODE_ENV !== 'test') console.log(`Found ${messages.length} messages (limit=${limit}, skip=${skip})`);
    res.json({ success: true, messages });
  } catch (err) {
    console.error('Error fetching messages:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Get chat list for current user (like Instagram chat list)
exports.getChatList = async (req, res) => {
  const currentUserId = req.userId; // custom userId from JWT

  try {
  if(process.env.NODE_ENV !== 'test') console.log('Get Chat List Request for user:', currentUserId);

    // Find current user
    const currentUser = await User.findOne({ userId: currentUserId });
    if (!currentUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Get all messages where current user is either sender or receiver
    const messages = await Message.find({
      $or: [
        { sender: currentUser._id },
        { receiver: currentUser._id }
      ]
    }).populate('sender receiver', 'userId username profilePhoto').sort({ createdAt: -1 });

    // Group messages by conversation (other user)
    const chatMap = new Map();
    
    messages.forEach(message => {
      const otherUser = message.sender._id.toString() === currentUser._id.toString() 
        ? message.receiver 
        : message.sender;
      
      const otherUserId = otherUser.userId;
      
      if (!chatMap.has(otherUserId)) {
        // Count unread messages for this conversation
        const unreadCount = messages.filter(msg => 
          msg.sender._id.toString() === otherUser._id.toString() && 
          msg.receiver._id.toString() === currentUser._id.toString() && 
          !msg.isRead
        ).length;
        let lastMessageText = message.message;
        if (message.messageType === 'sharedPost') {
          lastMessageText = 'Shared a post';
        } else if (message.messageType === 'media') {
          // human-friendly label for media
          if (message.mediaType === 'image') lastMessageText = 'Sent a photo';
          else if (message.mediaType === 'video') lastMessageText = 'Sent a video';
          else lastMessageText = 'Sent a file';
        }
        chatMap.set(otherUserId, {
          user: {
            userId: otherUser.userId,
            username: otherUser.username,
            profilePhoto: otherUser.profilePhoto
          },
          lastMessage: lastMessageText,
          lastMessageTime: message.createdAt,
          unreadCount
        });
      }
    });

    const chatList = Array.from(chatMap.values()).sort((a, b) => 
      new Date(b.lastMessageTime) - new Date(a.lastMessageTime)
    );

  if(process.env.NODE_ENV !== 'test') console.log(`Found ${chatList.length} chat conversations`);
    res.json({ success: true, chats: chatList });
  } catch (err) {
    console.error('Error fetching chat list:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Get unread message count for current user
exports.getUnreadCount = async (req, res) => {
  const currentUserId = req.userId; // custom userId from JWT

  try {
    // Find current user
    const currentUser = await User.findOne({ userId: currentUserId });
    if (!currentUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Count unread messages where current user is receiver
    const unreadCount = await Message.countDocuments({
      receiver: currentUser._id,
      isRead: false
    });

    res.json({ success: true, unreadCount });
  } catch (err) {
    console.error('Error fetching unread count:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Share a post to another user
exports.sharePost = async (req, res) => {
  const { receiverId, postId } = req.body; // receiverId is custom userId
  const senderUserId = req.userId; // custom userId from JWT

  try {
    if(process.env.NODE_ENV !== 'test'){
      console.log('Share Post Request:');
      console.log('- Sender ID:', senderUserId);
      console.log('- Receiver ID:', receiverId);
      console.log('- Post ID:', postId);
    }

    // Check if users can chat
    const canChat = await canUsersChat(senderUserId, receiverId);
    if (!canChat) {
      return res.status(403).json({ error: 'You cannot share posts to this user. You need to be connected first.' });
    }

    // Find users by custom userId
    const sender = await User.findOne({ userId: senderUserId });
    const receiver = await User.findOne({ userId: receiverId });

    if (!sender || !receiver) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Check if post exists
    const post = await Userpost.findById(postId);
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    // Create new message with shared post
    const newMessage = new Message({
      sender: sender._id, // Use MongoDB _id for internal relations
      receiver: receiver._id,
      messageType: 'sharedPost',
      sharedPost: postId,
      isRead: false
    });

    await newMessage.save();

    // Notify receiver about shared post
    try {
      await Notification.create({
        user: receiver._id,
        fromUser: sender._id,
        type: 'generic',
        message: `${sender.username} shared a post with you`,
        post: post._id,
      });
    } catch (nerr) {
      console.error('Failed to create share notification:', nerr.message);
    }

  if(process.env.NODE_ENV !== 'test') console.log('Post shared successfully');
    res.json({ success: true, message: 'Post shared successfully' });
  } catch (err) {
    console.error('Error sharing post:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Send a media message (image/video/file)
exports.sendMedia = async (req, res) => {
  const senderUserId = req.userId;
  const { receiverUserId } = req.body; // receiver custom id
  try {
    if (!req.file) return res.status(400).json({ error: 'No media file uploaded' });

    const sender = await User.findOne({ userId: senderUserId });
    const receiver = await User.findOne({ userId: receiverUserId });
    if (!sender || !receiver) return res.status(404).json({ error: 'User not found' });

    // Build URL path to uploaded file (served under /uploads)
    const filename = req.file.filename;
    const relPath = `/uploads/${filename}`;
    const mime = req.file.mimetype || '';
    const mediaType = mime.startsWith('video') ? 'video' : (mime.startsWith('image') ? 'image' : 'file');

    const newMessage = new Message({
      sender: sender._id,
      receiver: receiver._id,
      messageType: 'media',
      mediaUrl: relPath,
      mediaType,
      isRead: false,
    });
    await newMessage.save();

    if(process.env.NODE_ENV !== 'test'){
      console.log('[diag:sendMedia] saved media message', {
        _id: newMessage._id.toString(),
        mediaType,
        mediaUrl: newMessage.mediaUrl,
        sender: sender.userId,
        receiver: receiver.userId,
        createdAt: newMessage.createdAt?.toISOString?.()
      });
    }

    try {
      await Notification.create({
        user: receiver._id,
        fromUser: sender._id,
        type: 'generic',
        message: `${sender.username} sent you a ${mediaType}`,
        post: null,
      });
    } catch (nerr) {
      console.error('Failed to create media notification:', nerr.message);
    }

    res.json({ success: true, message: 'Media sent successfully' });
  } catch (err) {
    console.error('Error sending media:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};
