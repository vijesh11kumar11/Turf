const mongoose = require('mongoose');

// Represents a physical playable sub-area (UNIT) or a composite (BUNDLE)
// Additive model – does not affect legacy single-court behavior.
const TurfUnitSchema = new mongoose.Schema({
  turf: { type: mongoose.Schema.Types.ObjectId, ref: 'Turf', index: true, required: true },
  name: { type: String, required: true },
  code: { type: String, required: true }, // short unique per turf (e.g. HA, HB, FULL, N1)
  kind: { type: String, enum: ['UNIT','BUNDLE'], required: true },
  childUnits: [{ type: mongoose.Schema.Types.ObjectId, ref: 'TurfUnit' }], // only if BUNDLE
  bundleMultiplier: { type: Number }, // optional for pricing strategy SUM_MULTIPLIER
  propagateDown: { type: Boolean, default: false }, // if true CLOSE rules cascade to children
  active: { type: Boolean, default: true },
  order: { type: Number, default: 0 },
  metadata: {
    sport: { type: String }, // 'football','cricket', etc.
    position: {
      x: { type:Number, min:0, max:1 },
      y: { type:Number, min:0, max:1 }
    },
    size: { // reserved for drag-resize (w,h 0..1 relative canvas fractions)
      w: { type:Number, min:0, max:1 },
      h: { type:Number, min:0, max:1 }
    }
  }
},{ timestamps: true });

TurfUnitSchema.index({ turf: 1, code: 1 }, { unique: true });

module.exports = mongoose.model('TurfUnit', TurfUnitSchema);
