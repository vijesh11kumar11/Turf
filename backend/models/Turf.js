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

  // ===== Advanced Layout Feature Fields =====
  layoutEnabled: { type: Boolean, default: false }, // gate for advanced multi-unit layout
  layoutVersion: { type: Number, default: 0 }, // bump when enabling / major changes
  appliedTemplate: { type: String }, // e.g. 'football','cricket_nets','badminton'
  revenueGoal: { type: Number }, // optional target for dashboard
  unitsCount: { type: Number, default: 0 },
  bundlesCount: { type: Number, default: 0 },
  sportDisplayCounts: { type: Map, of: Number, default: () => new Map([['football', 1]]) } // Track added sports with their counts
}, { timestamps: true });

module.exports = mongoose.model('Turf', TurfSchema);
