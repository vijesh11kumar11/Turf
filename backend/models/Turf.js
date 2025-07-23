const mongoose = require('mongoose');

const TurfSchema = new mongoose.Schema({
  turfName: String,
  logo: String, // image URL of turf logo
  location: String,
  timings: String,
  facilities: [String],
  bio: String, // ✅ new field
  images: [String], // post images
  isVerified: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model('Turf', TurfSchema);
