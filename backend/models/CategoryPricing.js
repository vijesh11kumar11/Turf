const mongoose = require('mongoose');

/**
 * CategoryPricing Model
 * Stores pricing configuration for time-of-day categories (offpeak, morning, afternoon, evening)
 * with flexible hour ranges that can be customized per owner/sport
 * 
 * Note: discounts and finalPrices use Mixed type (not Map) because keys contain dots (e.g., "2.0" for 2 hours)
 * which Mongoose Maps don't support.
 */
const categoryPricingSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'Owner', required: true, index: true },
  sport: { type: String, default: 'all' }, // 'all', 'football', 'basketball', etc.
  
  // Category definitions with flexible hour ranges
  categories: {
    offpeak: {
      name: { type: String, default: 'Off Peak' },
      icon: { type: String, default: '🌙' },
      startHour: { type: Number, default: 1 }, // 1 AM
      endHour: { type: Number, default: 6 },   // 6 AM
      basePrice: { type: Number, default: 600 },
      selectedHours: { type: Number, default: 2 },
      selectedMinutes: { type: Number, default: 0 },
      discounts: { type: mongoose.Schema.Types.Mixed, default: {} }, // { "2.0": 8, "3.0": 11 } discount % per duration
      finalPrices: { type: mongoose.Schema.Types.Mixed, default: {} } // { "2.0": 550, "3.0": 800 } final price per duration
    },
    morning: {
      name: { type: String, default: 'Morning' },
      icon: { type: String, default: '☀️' },
      startHour: { type: Number, default: 6 },  // 6 AM
      endHour: { type: Number, default: 12 },   // 12 PM
      basePrice: { type: Number, default: 800 },
      selectedHours: { type: Number, default: 2 },
      selectedMinutes: { type: Number, default: 0 },
      discounts: { type: mongoose.Schema.Types.Mixed, default: {} },
      finalPrices: { type: mongoose.Schema.Types.Mixed, default: {} }
    },
    afternoon: {
      name: { type: String, default: 'Afternoon' },
      icon: { type: String, default: '🌤️' },
      startHour: { type: Number, default: 12 }, // 12 PM
      endHour: { type: Number, default: 18 },   // 6 PM
      basePrice: { type: Number, default: 1000 },
      selectedHours: { type: Number, default: 2 },
      selectedMinutes: { type: Number, default: 0 },
      discounts: { type: mongoose.Schema.Types.Mixed, default: {} },
      finalPrices: { type: mongoose.Schema.Types.Mixed, default: {} }
    },
    evening: {
      name: { type: String, default: 'Evening' },
      icon: { type: String, default: '🌆' },
      startHour: { type: Number, default: 18 }, // 6 PM
      endHour: { type: Number, default: 24 },   // 12 AM (midnight)
      basePrice: { type: Number, default: 1200 },
      selectedHours: { type: Number, default: 2 },
      selectedMinutes: { type: Number, default: 0 },
      discounts: { type: mongoose.Schema.Types.Mixed, default: {} },
      finalPrices: { type: mongoose.Schema.Types.Mixed, default: {} }
    }
  }
}, {
  timestamps: true
});

// Index for fast lookups by owner and sport
categoryPricingSchema.index({ owner: 1, sport: 1 });

module.exports = mongoose.model('CategoryPricing', categoryPricingSchema);
