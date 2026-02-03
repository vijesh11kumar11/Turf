const mongoose = require('mongoose');
const Slot = require('../models/Slot');

mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');

setTimeout(async () => {
  try {
    const slots = await Slot.find({
      date: { $gte: new Date('2026-02-03T00:00:00.000Z'), $lt: new Date('2026-02-04T00:00:00.000Z') }
    }).select('startTime endTime price durationMinutes').sort('startTime').lean();
    
    console.log('Slots without price:');
    const noPriceSlots = slots.filter(s => !s.price || s.price === 0);
    noPriceSlots.forEach(s => {
      const istTime = new Date(s.startTime.getTime() + 5.5*60*60*1000);
      const istEnd = new Date(s.endTime.getTime() + 5.5*60*60*1000);
      console.log('  IST:', istTime.toISOString().substr(11,5), '-', istEnd.toISOString().substr(11,5), 
                  'UTC:', s.startTime.toISOString(), 'Duration:', s.durationMinutes, 'Price:', s.price);
    });
    
    console.log('\nTotal slots:', slots.length);
    console.log('Slots without price:', noPriceSlots.length);
    console.log('Slots with price:', slots.filter(s => s.price > 0).length);
    
    // Check boundary slots around 5 AM IST (23:30 UTC previous day)
    console.log('\n=== Checking boundary slots around 5 AM IST ===');
    const boundarySlotsUTC = slots.filter(s => {
      const utcHour = s.startTime.getUTCHours();
      const utcMin = s.startTime.getUTCMinutes();
      return (utcHour === 23 && utcMin >= 0) || (utcHour === 0 && utcMin === 0);
    });
    
    boundarySlotsUTC.forEach(s => {
      const istTime = new Date(s.startTime.getTime() + 5.5*60*60*1000);
      console.log('  IST:', istTime.toISOString().substr(11,8), 
                  'UTC:', s.startTime.toISOString().substr(11,8), 
                  'Duration:', s.durationMinutes + 'min',
                  'Price: ₹' + (s.price || 0));
    });
    
    process.exit(0);
  } catch(e) {
    console.error('Error:', e);
    process.exit(1);
  }
}, 1000);
