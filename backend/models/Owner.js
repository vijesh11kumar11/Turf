const mongoose = require('mongoose');

const ownerSchema = new mongoose.Schema({
  phone: { type: String, required: true, unique: true },
  username: { type: String, required: true },
  turfName: { type: String, required: true },
  email: { type: String, required: true },
  password: { type: String, required: true },
  address: { type: String, required: true },
  gstDocUrl: { type: String, required: true },
  landDocUrl: { type: String, required: true },
  verified: { type: Boolean, default: false },
  role: { type: String, default: 'owner' },

  // 👇 Add these new fields
  turf: { type: mongoose.Schema.Types.ObjectId, ref: 'Turf' }, // Link to turf details
  followers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  following: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Owner' }],
}, { timestamps: true });

module.exports = mongoose.model('Owner', ownerSchema);
