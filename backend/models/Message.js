const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema(
  {
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    receiver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    message: { type: String, required: false }, // Optional for shared posts
    isRead: { type: Boolean, default: false },
    timestamp: { type: Date, default: Date.now },
    messageType: { type: String, enum: ['text', 'sharedPost', 'media'], default: 'text' },
  sharedPost: { type: mongoose.Schema.Types.ObjectId, ref: 'UserPost', required: false }, // Reference to shared user post
    mediaUrl: { type: String, required: false },
    mediaType: { type: String, enum: ['image', 'video', 'file'], required: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Message', messageSchema);
