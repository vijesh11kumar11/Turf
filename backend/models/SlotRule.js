const mongoose = require('mongoose');

// days_of_week bitmask helper (Mon=1 << 0 ... Sun=1 << 6)
// Use helper functions in code (not static methods here for simplicity)
const TimeRangeSchema = new mongoose.Schema({
  start: { type: String, required: true }, // HH:MM 24h
  end: { type: String, required: true }    // HH:MM 24h (treat as half-open [start,end))
},{ _id:false });

const SlotRuleSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'Owner', required: true, index: true },
  turf: { type: mongoose.Schema.Types.ObjectId, ref: 'Turf', index: true },
  unit: { type: mongoose.Schema.Types.ObjectId, ref: 'TurfUnit' }, // Optional: for sport-isolated rules
  sport: { type: String, index: true }, // Sport name for filtering (basketball, badminton, etc.)
  mode: { type: String, enum: ['today', 'week', 'custom'], index: true }, // Rule mode
  date: { type: Date, index: true }, // Single date for today mode
  category: { type: String }, // Time category (offpeak, morning, afternoon, evening, base)
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} }, // Store sport info, etc.
  action: { type: String, enum: ['CLOSE','PRICE'], required: true },
  price: { type: Number }, // required if action PRICE (validated in pre-save)
  date_start: { type: Date, required: true },
  date_end: { type: Date, required: true },
  days_of_week: { type: Number, required: true }, // 7-bit bitmask (Mon bit0 .. Sun bit6)
  time_ranges: { type: [TimeRangeSchema], default: [] },
  exclusions: { type: [Date], default: [] },
  priority: { type: Number, default: 10 },
  status: { type: String, enum: ['ACTIVE','DRAFT'], default: 'ACTIVE' },
  locked: { type: Boolean, default: false },
  created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'Owner' },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now }
});

SlotRuleSchema.pre('save', function(next){
  if(this.action === 'PRICE' && (this.price == null || isNaN(this.price))) {
    return next(new Error('PRICE rule must include price')); 
  }
  if(this.action === 'CLOSE') this.price = undefined;
  if(this.date_end < this.date_start) return next(new Error('date_end before date_start'));
  this.updated_at = new Date();
  next();
});

SlotRuleSchema.index({ owner:1, date_start:1, date_end:1, priority:-1 });

module.exports = mongoose.model('SlotRule', SlotRuleSchema);
