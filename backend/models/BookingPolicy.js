const mongoose = require('mongoose');

// Recurring blackout/maintenance windows
const RecurringBlackoutSchema = new mongoose.Schema({
  name: { type: String, required: true }, // e.g., "Weekly Maintenance"
  recurrence: { 
    type: String, 
    enum: ['DAILY', 'WEEKLY', 'MONTHLY'], 
    required: true 
  },
  days_of_week: { type: Number }, // 7-bit bitmask for WEEKLY (Mon bit0 .. Sun bit6)
  day_of_month: { type: Number, min: 1, max: 31 }, // for MONTHLY
  time_start: { type: String, required: true }, // HH:MM 24h
  time_end: { type: String, required: true }, // HH:MM 24h
  effective_from: { type: Date, required: true },
  effective_until: { type: Date }, // null = indefinite
  status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' }
}, { _id: false });

const BookingPolicySchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'Owner', required: true, index: true },
  turf: { type: mongoose.Schema.Types.ObjectId, ref: 'Turf', index: true },
  unit: { type: mongoose.Schema.Types.ObjectId, ref: 'TurfUnit' }, // null = applies to all units
  
  // Booking duration constraints
  min_booking_duration: { type: Number, default: 30 }, // minutes
  max_booking_duration: { type: Number, default: 120 }, // minutes
  
  // Advance booking constraints
  min_lead_time: { type: Number, default: 0 }, // minutes before slot time
  max_advance_booking: { type: Number, default: 30 }, // days in advance
  
  // Cancellation policy
  cancellation_window: { type: Number, default: 60 }, // minutes before slot - free cancellation
  cancellation_fee_percent: { type: Number, default: 0, min: 0, max: 100 }, // % of booking amount after window
  
  // Recurring blackouts/maintenance
  recurring_blackouts: { type: [RecurringBlackoutSchema], default: [] },
  
  // One-time maintenance windows
  maintenance_windows: [{
    name: { type: String, required: true },
    start_time: { type: Date, required: true },
    end_time: { type: Date, required: true },
    reason: { type: String }
  }],
  
  // Rule metadata
  status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
  priority: { type: Number, default: 10 },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now }
});

BookingPolicySchema.pre('save', function(next) {
  this.updated_at = new Date();
  next();
});

BookingPolicySchema.index({ owner: 1, turf: 1, status: 1 });

module.exports = mongoose.model('BookingPolicy', BookingPolicySchema);
