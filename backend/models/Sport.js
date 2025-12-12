const mongoose = require('mongoose');

const SportSchema = new mongoose.Schema({
  owner: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Owner', 
    required: true, 
    index: true 
  },
  turf: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Turf',
    index: true 
  },
  name: { 
    type: String, 
    required: true 
  },
  icon: { 
    type: String, 
    default: '⚽' 
  },
  active: { 
    type: Boolean, 
    default: true 
  },
  teamSize: {
    min: { type: Number, default: 5 },
    max: { type: Number, default: 11 }
  },
  defaultDuration: { 
    type: Number, 
    default: 60 
  }, // minutes
  minBookingDuration: { 
    type: Number, 
    default: 30 
  },
  maxBookingDuration: { 
    type: Number, 
    default: 120 
  },
  splitPricingEnabled: { 
    type: Boolean, 
    default: false 
  },
  defaultPrice: { 
    type: Number 
  },
  defaultPriceHalf: { 
    type: Number 
  },
  defaultPriceFull: { 
    type: Number 
  },
  description: { 
    type: String 
  },
  rules: [{ 
    type: String 
  }],
  equipment: [{ 
    type: String 
  }],
  created_at: { 
    type: Date, 
    default: Date.now 
  },
  updated_at: { 
    type: Date, 
    default: Date.now 
  }
});

SportSchema.pre('save', function(next) {
  this.updated_at = new Date();
  next();
});

SportSchema.index({ owner: 1, active: 1 });
SportSchema.index({ owner: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('Sport', SportSchema);
