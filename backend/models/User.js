const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  phone: { type: String, required: true, unique: true },
  role: { type: String, default: 'user' },

  // 👇 Add these
  followers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  following: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Owner' }],
}, { timestamps: true });

module.exports = mongoose.model('User', UserSchema);
