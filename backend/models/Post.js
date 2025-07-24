const mongoose = require('mongoose');

const postSchema = new mongoose.Schema({
  ownerId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Owner', 
    required: true 
  },
  turfId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Turf', 
    required: true 
  },
  description: { 
    type: String, 
    required: true,
    maxLength: 500 
  },
  mediaUrl: { 
    type: String, 
    required: true 
  },
  mediaType: { 
    type: String, 
    enum: ['image', 'video'], 
    required: true 
  },
  likes: [{ 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User' 
  }],
  comments: [{
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    text: { type: String, required: true },
    createdAt: { type: Date, default: Date.now }
  }],
  isActive: { 
    type: Boolean, 
    default: true 
  }
}, { 
  timestamps: true 
});

// Index for efficient queries
postSchema.index({ ownerId: 1, createdAt: -1 });
postSchema.index({ turfId: 1, createdAt: -1 });

module.exports = mongoose.model('Post', postSchema);
