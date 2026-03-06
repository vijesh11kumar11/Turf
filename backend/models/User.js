const mongoose = require('mongoose');
const bcrypt = require('bcryptjs'); // For password hashing

const UserSchema = new mongoose.Schema({
  userId: { 
    type: String, 
    required: true, 
    unique: true 
  }, // Unique user ID (Infinest ID) for each user
  phone: { 
    type: String, 
    required: true, 
    index: true // Multiple userIds can share the same phone number
  }, // Phone number can be shared by multiple users
  username: {
    type: String,
    required: true,
    unique: true, // legacy unique (kept for now; case-sensitive)
  }, // Username (Instagram-like ID)
  // Lower-cased shadow for case-insensitive uniqueness enforcement.
  usernameLower: {
    type: String,
    index: true,
    unique: true,
    sparse: true // in case older docs lack this until backfilled
  },
  email: { 
    type: String, 
    required: true, 
    unique: true 
  }, // Email address
  password: { 
    type: String, 
    required: true 
  }, // Hashed password
  role: { 
    type: String, 
    default: 'user' 
  }, // Role (user, owner, etc.)

  bio: { type: String, default: '' }, // Bio field
  profilePhoto: { type: String, default: '/uploads/default-profile.jpg' },
  location: { type: String, default: '' }, // City name (e.g. "Coimbatore")
  connectedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  
  followers: [{ 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User' 
  }], // Followers of the user
  following: [{ 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Owner' 
  }], // Turf owners that the user is following

}, { timestamps: true });

// Hash password before saving it to the database
UserSchema.pre('save', async function(next) {
  if (this.isModified('password')) {
    this.password = await bcrypt.hash(this.password, 10); // Hashing the password
  }
  if (this.isModified('username')) {
    this.usernameLower = this.username.toLowerCase();
  }
  next();
});

// Method to compare entered password with hashed password
UserSchema.methods.comparePassword = async function(password) {
  return await bcrypt.compare(password, this.password);
};

// Method to find user by either phone or username
UserSchema.statics.findByPhoneOrUsername = async function(phoneOrUsername) {
  const user = await this.findOne({
    $or: [{ phone: phoneOrUsername }, { username: phoneOrUsername }]
  });
  return user;
};

module.exports = mongoose.model('User', UserSchema);