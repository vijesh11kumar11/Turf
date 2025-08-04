const mongoose = require('mongoose');


const ownerSchema = new mongoose.Schema({
  ownerId: { 
    type: String, 
    unique: true,
    sparse: true // Allow temporary null values for existing records
  }, // Unique owner ID (similar to userId for Users)
  phone: { type: String, required: true, unique: true },
  username: { type: String, required: true },
  turfName: { type: String }, // Optional during registration, required during profile setup
  email: { type: String, required: true },
  password: { type: String, required: true },
  address: { type: String }, // Optional during registration, required during profile setup
  gstDocUrl: { type: String }, // Optional during registration, required during profile setup
  landDocUrl: { type: String }, // Optional during registration, required during profile setup
  gst: { type: String }, // GST number from registration
  verified: { type: Boolean, default: false },
  role: { type: String, default: 'owner' },
  profilePicture: { type: String }, // Add profile picture field


  // 👇 Add these new fields
  turf: { type: mongoose.Schema.Types.ObjectId, ref: 'Turf' }, // Link to turf details
  followers: [{
    type: mongoose.Schema.Types.ObjectId,
    refPath: 'followerTypes'
  }],
  followerTypes: [{
    type: String,
    enum: ['User', 'Owner'],
    default: 'Owner'
  }],
  following: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Owner' }],
 
  // Add notifications array
  notifications: [{
    type: { type: String, enum: ['follow', 'like', 'comment', 'share'], required: true },
    fromUser: { type: mongoose.Schema.Types.ObjectId, refPath: 'notifications.fromUserType' },
    fromUserType: { type: String, enum: ['User', 'Owner'], default: 'Owner' },
    fromUsername: { type: String },
    message: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
    read: { type: Boolean, default: false }
  }]
}, { timestamps: true });


module.exports = mongoose.model('Owner', ownerSchema);




