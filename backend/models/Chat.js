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
  participantsKey: { type: String }, // index & uniqueness applied below (removed inline to avoid duplicate warning)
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


// Unique pair index using normalized key
chatSchema.index({ participantsKey: 1 }, { unique: true });

// Pre-save: build participantsKey (supports exactly 2 participants; if more, sorts anyway)
chatSchema.pre('save', function(next){
  if (this.participants && this.participants.length) {
    const sorted = this.participants.map(p => p.toString()).sort();
    this.participantsKey = sorted.join(':');
  }
  next();
});

// Validate participant count to ensure exactly 2 participants
chatSchema.pre('validate', function(next) {
  if (this.participants.length !== 2) {
    return next(new Error('Chat must have exactly 2 participants.'));
  }
  next();
});


module.exports = mongoose.model('Chat', chatSchema);




