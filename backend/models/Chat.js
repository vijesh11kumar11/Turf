const mongoose = require('mongoose');


const messageSchema = new mongoose.Schema({
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'Owner', required: true },
  content: { type: String, required: true },
  messageType: { type: String, enum: ['text', 'shared_post'], default: 'text' },
  sharedPost: { type: mongoose.Schema.Types.ObjectId, ref: 'Post' },
  timestamp: { type: Date, default: Date.now },
  read: { type: Boolean, default: false }
});


const chatSchema = new mongoose.Schema({
  participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Owner', required: true }],
  messages: [messageSchema],
  lastMessage: {
    content: String,
    messageType: { type: String, enum: ['text', 'shared_post'], default: 'text' },
    sharedPost: { type: mongoose.Schema.Types.ObjectId, ref: 'Post' },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'Owner' },
    timestamp: { type: Date, default: Date.now }
  },
  updatedAt: { type: Date, default: Date.now }
}, { timestamps: true });


// Ensure only two participants per chat
chatSchema.index({ participants: 1 }, { unique: true });


module.exports = mongoose.model('Chat', chatSchema);




