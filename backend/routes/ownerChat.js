const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Chat = require('../models/Chat');
const Owner = require('../models/Owner');
const { verifyOwnerToken } = require('../middleware/auth');
const principalResolver = require('../middleware/principalResolver');

// Helper function to find owner by ownerId (custom string) or _id (MongoDB ObjectId)
const findOwnerById = async (id) => {
  if (mongoose.Types.ObjectId.isValid(id)) {
    return await Owner.findById(id);
  } else {
    return await Owner.findOne({ ownerId: id });
  }
};


// Get all chats for a user
router.get('/:ownerId/chats', verifyOwnerToken, principalResolver, async (req, res) => {
  try {
    const { ownerId } = req.params;
    // Auth owner must match requested owner
    if (!(req.auth?.ownerId === ownerId || req.auth?.ownerId === (await findOwnerById(ownerId))?._id.toString())) {
      return res.status(403).json({ error: 'Forbidden' });
    }
   
    const chats = await Chat.find({
      participants: ownerId
    })
    .populate('participants', 'username turfName')
    .populate('lastMessage.sender', 'username')
    .populate({
      path: 'lastMessage.sharedPost',
      select: 'mediaUrl mediaType ownerId',
      populate: {
        path: 'ownerId',
        select: 'username profilePicture turf',
        populate: {
          path: 'turf',
          select: 'logo'
        }
      }
    })
    .sort({ updatedAt: -1 });


    const formattedChats = chats.map(chat => {
      const otherParticipant = chat.participants.find(p => p._id.toString() !== ownerId);
     
      // Enhanced debugging for shared posts
      if (chat.lastMessage?.messageType === 'shared_post' && chat.lastMessage?.sharedPost) {
        console.log('=== BACKEND SHARED POST DEBUG ===');
        console.log('Original sharedPost:', JSON.stringify(chat.lastMessage.sharedPost, null, 2));
        console.log('MediaUrl:', chat.lastMessage.sharedPost.mediaUrl);
        console.log('OwnerId populated:', JSON.stringify(chat.lastMessage.sharedPost.ownerId, null, 2));
        console.log('================================');


        // Ensure full URLs for media and profile pictures
        if (chat.lastMessage.sharedPost.mediaUrl && !chat.lastMessage.sharedPost.mediaUrl.startsWith('http')) {
          chat.lastMessage.sharedPost.mediaUrl = `${req.protocol}://${req.get('host')}${chat.lastMessage.sharedPost.mediaUrl}`;
        }
       
        if (chat.lastMessage.sharedPost.ownerId?.profilePicture && !chat.lastMessage.sharedPost.ownerId.profilePicture.startsWith('http')) {
          chat.lastMessage.sharedPost.ownerId.profilePicture = `${req.protocol}://${req.get('host')}${chat.lastMessage.sharedPost.ownerId.profilePicture}`;
        }
       
        if (chat.lastMessage.sharedPost.ownerId?.turf?.logo && !chat.lastMessage.sharedPost.ownerId.turf.logo.startsWith('http')) {
          chat.lastMessage.sharedPost.ownerId.turf.logo = `${req.protocol}://${req.get('host')}${chat.lastMessage.sharedPost.ownerId.turf.logo}`;
        }
      }
     
      return {
        _id: chat._id,
        participant: otherParticipant,
        lastMessage: chat.lastMessage,
        updatedAt: chat.updatedAt
      };
    });


    res.json({ chats: formattedChats });
  } catch (error) {
    console.error('Get chats error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});


// Get or create a chat between two users
router.post('/:ownerId/chat/:targetId', verifyOwnerToken, principalResolver, async (req, res) => {
  try {
    const { ownerId, targetId } = req.params;
    if (!(req.auth?.ownerId === ownerId || req.auth?.ownerId === (await findOwnerById(ownerId))?._id.toString())) {
      return res.status(403).json({ error: 'Forbidden' });
    }
   
    // Ensure participants are converted to ObjectId for queries
    const ownerObjectId = mongoose.Types.ObjectId(ownerId);
    const targetObjectId = mongoose.Types.ObjectId(targetId);

    // Use ObjectId in participantsKey logic
    const keyParts = [ownerObjectId, targetObjectId].map(String).sort();
    const participantsKey = keyParts.join(':');

    // Check if chat already exists by participantsKey OR legacy query
    let chat = await Chat.findOne({ participantsKey })
      .populate('participants', 'username turfName')
      .populate('messages.sender', 'username')
      .populate('messages.sharedPost', 'mediaUrl mediaType ownerId turfId createdAt')
      .populate({
        path: 'messages.sharedPost',
        populate: {
          path: 'ownerId',
          select: 'username profilePicture turf',
          populate: {
            path: 'turf',
            select: 'logo'
          }
        }
      })
      .populate({
        path: 'messages.sharedPost',
        populate: {
          path: 'turfId',
          select: 'name'
        }
      });


    if (!chat) {
      // Fallback legacy existence check if participantsKey missing in older docs
      chat = await Chat.findOne({ participants: { $all: keyParts } });
    }

    if (!chat) {
      chat = new Chat({ participants: keyParts, messages: [] });
      await chat.save(); // pre-save hook sets participantsKey
      await chat.populate('participants', 'username turfName');
    }


    res.json({ chat });
  } catch (error) {
    console.error('Get/Create chat error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});


// Send a message
router.post('/:ownerId/chat/:chatId/message', verifyOwnerToken, principalResolver, async (req, res) => {
  try {
    const { ownerId, chatId } = req.params;
    if (!(req.auth?.ownerId === ownerId || req.auth?.ownerId === (await findOwnerById(ownerId))?._id.toString())) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { content } = req.body;


    const chat = await Chat.findById(chatId);
    if (!chat) {
      return res.status(404).json({ error: 'Chat not found' });
    }


    // Check if user is participant
    if (!chat.participants.includes(ownerId)) {
      return res.status(403).json({ error: 'Not authorized' });
    }


    const newMessage = {
      sender: ownerId,
      content,
      timestamp: new Date(),
      read: false
    };


    chat.messages.push(newMessage);
    chat.lastMessage = {
      content,
      sender: ownerId,
      timestamp: new Date()
    };
    chat.updatedAt = new Date();


    await chat.save();
    await chat.populate('messages.sender', 'username');


    res.json({
      success: true,
      message: newMessage,
      chat
    });
  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});


// Get messages for a specific chat
router.get('/:ownerId/chat/:chatId/messages', verifyOwnerToken, principalResolver, async (req, res) => {
  try {
    const { ownerId, chatId } = req.params;
    if (!(req.auth?.ownerId === ownerId || req.auth?.ownerId === (await findOwnerById(ownerId))?._id.toString())) {
      return res.status(403).json({ error: 'Forbidden' });
    }
   
    const chat = await Chat.findById(chatId)
      .populate('messages.sender', 'username turfName')
      .populate('messages.sharedPost', 'mediaUrl mediaType ownerId turfId createdAt')
      .populate({
        path: 'messages.sharedPost',
        populate: {
          path: 'ownerId',
          select: 'username profilePicture turf',
          populate: {
            path: 'turf',
            select: 'logo'
          }
        }
      })
      .populate({
        path: 'messages.sharedPost',
        populate: {
          path: 'turfId',
          select: 'name'
        }
      })
      .populate('participants', 'username turfName');


    if (!chat) {
      return res.status(404).json({ error: 'Chat not found' });
    }


    // Check if user is participant
    if (!chat.participants.some(p => p._id.toString() === ownerId)) {
      return res.status(403).json({ error: 'Not authorized' });
    }


    // Mark messages as read for the current user
    chat.messages.forEach(message => {
      if (message.sender._id.toString() !== ownerId) {
        message.read = true;
      }
    });
    await chat.save();


    res.json({
      chat,
      messages: chat.messages
    });
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});


// Get followers list for chat
router.get('/:ownerId/followers', verifyOwnerToken, principalResolver, async (req, res) => {
  try {
    const { ownerId } = req.params;
    if (!(req.auth?.ownerId === ownerId || req.auth?.ownerId === (await findOwnerById(ownerId))?._id.toString())) {
      return res.status(403).json({ error: 'Forbidden' });
    }
   
    const owner = await findOwnerById(ownerId);
   
    if (!owner) {
      return res.status(404).json({ error: 'Owner not found' });
    }


    // Manually populate followers to ensure proper data retrieval
    const followerDocs = [];
    for (const followerId of owner.followers) {
      const follower = await findOwnerById(followerId);
      if (follower) {
        followerDocs.push(follower);
      }
    }


    res.json({
      followers: followerDocs
    });
  } catch (error) {
    console.error('Get followers error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});


module.exports = router;

