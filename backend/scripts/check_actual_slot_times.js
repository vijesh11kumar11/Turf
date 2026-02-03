const mongoose = require('mongoose');
const Slot = require('../models/Slot');

async function checkActualSlotTimes() {
  await mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');
  
  console.log('\n=== CHECKING ACTUAL SLOT TIMES IN DATABASE ===\n');
  
  const feb3Morning = await Slot.find({
    date: { $gte: new Date('2026-02-03T00:00:00Z'), $lt: new Date('2026-02-04T00:00:00Z') },
    start: { $gte: new Date('2026-02-03T00:30:00Z'), $lt: new Date('2026-02-03T06:30:00Z') },
    status: 'closed'
  }).sort({ start: 1 }).limit(10).lean();
  
  console.log('CLOSED SLOTS (should be Morning 6AM-12PM IST = UTC 00:30-06:30):');
  console.log('Count:', feb3Morning.length);
  console.log('\nFirst 10 closed slots:');
  feb3Morning.forEach((slot, i) => {
    const startUTC = slot.start;
    const endUTC = slot.end;
    
    // Convert to IST (UTC + 330 minutes)
    const startIST = new Date(startUTC.getTime() + 330 * 60000);
    const endIST = new Date(endUTC.getTime() + 330 * 60000);
    
    console.log(`\n${i+1}. Slot ID: ${slot._id}`);
    console.log(`   UTC times: ${startUTC.toISOString()} → ${endUTC.toISOString()}`);
    console.log(`   IST times: ${startIST.toISOString()} → ${endIST.toISOString()}`);
    console.log(`   Duration: ${slot.duration}min, Price: ₹${slot.price}, Status: ${slot.status}`);
    console.log(`   Category: ${slot.time_category || 'none'}, Band: ${slot.time_band}`);
  });
  
  const allFeb3 = await Slot.countDocuments({
    date: { $gte: new Date('2026-02-03T00:00:00Z'), $lt: new Date('2026-02-04T00:00:00Z') }
  });
  
  const availableFeb3 = await Slot.countDocuments({
    date: { $gte: new Date('2026-02-03T00:00:00Z'), $lt: new Date('2026-02-04T00:00:00Z') },
    status: 'available'
  });
  
  const closedFeb3 = await Slot.countDocuments({
    date: { $gte: new Date('2026-02-03T00:00:00Z'), $lt: new Date('2026-02-04T00:00:00Z') },
    status: 'closed'
  });
  
  console.log('\n\n=== SLOT STATISTICS FOR FEB 3, 2026 ===');
  console.log('Total slots:', allFeb3);
  console.log('Available:', availableFeb3);
  console.log('Closed:', closedFeb3);
  
  await mongoose.disconnect();
}

checkActualSlotTimes().catch(console.error);
