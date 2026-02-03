const mongoose = require('mongoose');
const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');

async function checkSync() {
  await mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');
  
  console.log('\n=== DATABASE SYNC CHECK ===\n');
  
  const slotCount = await Slot.countDocuments({});
  const ruleCount = await SlotRule.countDocuments({});
  
  console.log('Total Slots (all dates):', slotCount);
  console.log('Total SlotRules (all dates):', ruleCount);
  
  const feb3Rules = await SlotRule.find({
    date: { $gte: new Date('2026-02-03T00:00:00Z'), $lt: new Date('2026-02-04T00:00:00Z') }
  }).countDocuments();
  
  const feb3Slots = await Slot.find({
    date: { $gte: new Date('2026-02-03T00:00:00Z'), $lt: new Date('2026-02-04T00:00:00Z') }
  }).countDocuments();
  
  console.log('\nFeb 3, 2026 specific:');
  console.log('  Slots:', feb3Slots);
  console.log('  Rules:', feb3Rules);
  
  console.log('\n=== SYNC STATUS ===');
  if(slotCount === 0 && ruleCount === 0) {
    console.log('✅ BOTH EMPTY - Database is clean and in sync');
  } else if(slotCount > 0 && ruleCount > 0) {
    console.log('⚠️  BOTH HAVE DATA - Check if they match');
  } else {
    console.log('❌ MISMATCH - Slots:', slotCount, 'Rules:', ruleCount);
  }
  
  console.log('\n');
  await mongoose.disconnect();
}

checkSync().catch(console.error);
