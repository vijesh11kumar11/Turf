const mongoose = require('mongoose');

const SlotSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'Owner', required: true },
  turf: { type: mongoose.Schema.Types.ObjectId, ref: 'Turf' },
  // Optional link to a specific layout unit (atomic court) or bundle; null for legacy single-surface slots
  unit: { type: mongoose.Schema.Types.ObjectId, ref: 'TurfUnit', index: true },
  // Sport type for slot visualization and filtering (basketball, football, golf, etc.)
  sportType: { type: String, default: 'football' },
  // Metadata for sport-specific info (matches SlotRule structure)
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  date: { type: Date, required: true }, // midnight truncated (local)
  startTime: { type: Date, required: true },
  endTime: { type: Date, required: true },
  durationMinutes: { type: Number, required: true, enum: [30,60,120] },
  price: { type: Number, required: true },
  baseComparisonPrice: { type: Number }, // used for discount display
  // Time category for pricing/discount purposes (offpeak, morning, afternoon, evening)
  category: { type: String, enum: ['offpeak','morning','afternoon','evening'] },
  // Booking lifecycle: available -> reserved (pending payment) -> booked (or closed by owner)
  status: { type: String, enum: ['available','reserved','booked','closed'], default: 'available', index: true },
  reservedByUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  bookedByUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  paidAt: { type: Date },
  pricingMeta: {
    dayType: { type: String, enum: ['weekday','weekend'] },
    timeBand: { type: String, enum: ['day','evening'] },
  durationGroup: { type: String },
  managedTag: { type: String },
  },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

// Updated uniqueness: include turf to prevent collisions when unit is null across multiple turfs.
// Legacy index was: { owner:1, unit:1, startTime:1, durationMinutes:1 }
// New compound unique index differentiates turfs while still grouping by owner.
SlotSchema.index({ owner:1, turf:1, unit:1, startTime:1, durationMinutes:1 }, { unique: true });
SlotSchema.index({ date:1, owner:1 });

SlotSchema.pre('save', function(next){ this.updatedAt = new Date(); next(); });

module.exports = mongoose.model('Slot', SlotSchema);
