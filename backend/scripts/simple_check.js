require('dotenv').config();
const mongoose = require('mongoose');
const Slot = require('../models/Slot');

(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    
    const total = await Slot.countDocuments();
    console.log('Total slots:', total);
    
    const jan29 = await Slot.countDocuments({ 
      date: { 
        $gte: new Date('2026-01-29T00:00:00Z'), 
        $lt: new Date('2026-01-30T00:00:00Z') 
      } 
    });
    console.log('Jan 29 slots:', jan29);
    
    // Check evening hours specifically
    const evening = await Slot.countDocuments({
      startTime: { 
        $gte: new Date('2026-01-29T18:00:00Z'),
        $lt: new Date('2026-01-30T00:00:00Z')
      }
    });
    console.log('Evening slots (18:00-24:00):', evening);
    
    // Get one evening slot if any
    const sample = await Slot.findOne({
      startTime: { $gte: new Date('2026-01-29T18:00:00Z') }
    });
    
    if (sample) {
      console.log('\nSample evening slot:', {
        startTime: sample.startTime,
        endTime: sample.endTime,
        price: sample.price
      });
    } else {
      console.log('\n❌ NO evening slots found');
    }
    
    await mongoose.connection.close();
  } catch (e) {
    console.error('Error:', e.message);
    process.exit(1);
  }
})();
