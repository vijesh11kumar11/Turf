const mongoose = require('mongoose');

const TodaySlotHistorySchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'Owner', required: true, index: true },
  turf: { type: mongoose.Schema.Types.ObjectId, ref: 'Turf', index: true },
  date: { type: Date, required: true, index: true }, // The specific date (1.1.2026, 2.1.2026, etc.)
  sportType: { type: String, default: 'football' }, // basketball, golf, football, etc.
  rules: [{ type: mongoose.Schema.Types.Mixed }], // Archived rules from that day
  slotCount: { type: Number, default: 0 }, // How many slots were generated
  archived_at: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now }
});

// Index for efficient querying and cleanup
TodaySlotHistorySchema.index({ owner: 1, date: 1 });
TodaySlotHistorySchema.index({ archived_at: 1 }); // For cleanup queries

// TTL index - automatically delete documents older than 15 days
TodaySlotHistorySchema.index({ archived_at: 1 }, { expireAfterSeconds: 15 * 24 * 60 * 60 }); // 15 days

module.exports = mongoose.model('TodaySlotHistory', TodaySlotHistorySchema);
