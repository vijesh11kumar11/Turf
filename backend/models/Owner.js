const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');


const ownerSchema = new mongoose.Schema({
  ownerId: { 
    type: String, 
    unique: true,
    sparse: true // Allow temporary null values for existing records
  }, // Unique owner ID (similar to userId for Users)
  phone: { type: String, required: true, unique: true },
  username: { type: String, required: true },
  turfName: { type: String }, // Optional during registration, required during profile setup
  email: { type: String, required: true, unique: true }, // Added unique index for email
  password: { type: String, required: true },
  address: { type: String }, // Optional during registration, required during profile setup
  gstDocUrl: { type: String }, // Optional during registration, required during profile setup
  landDocUrl: { type: String }, // Optional during registration, required during profile setup
  gst: { type: String }, // GST number from registration
  profileCompleted: { type: Boolean, default: false }, // Indicates profile setup completion
  verified: { type: Boolean, default: false },
  role: { type: String, default: 'owner' },
  location: { type: String, default: '' }, // City name (e.g. "Coimbatore")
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
// Hash password if modified (backward compatible: detect already-hashed strings by bcrypt prefix $2a/$2b/$2y)
ownerSchema.pre('save', async function(next){
  try {
    if(this.isModified('password')){
      const val = this.password || '';
      if(!/^\$2[aby]\$\d+\$/.test(val)){ // not already hashed
        this.password = await bcrypt.hash(val, 10);
      }
    }
    next();
  } catch(err){
    next(err);
  }
});

ownerSchema.methods.comparePassword = function(candidate){
  return bcrypt.compare(candidate, this.password);
};

module.exports = mongoose.model('Owner', ownerSchema);




