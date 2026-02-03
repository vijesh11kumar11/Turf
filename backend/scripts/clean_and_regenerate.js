const mongoose = require('mongoose');
const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');

async function cleanAndRegenerate() {
  await mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');
  
  console.log('\n=== CLEANING ALL SLOTS AND RULES ===\n');
  
  // Delete ALL slots
  const deletedSlots = await Slot.deleteMany({});
  console.log('✅ Deleted', deletedSlots.deletedCount, 'slots');
  
  // Delete ALL slot rules
  const deletedRules = await SlotRule.deleteMany({});
  console.log('✅ Deleted', deletedRules.deletedCount, 'slot rules');
  
  console.log('\n✅ Database cleaned! Now regenerate slots in the UI.');
  console.log('📋 Steps:');
  console.log('1. Set base price ₹300');
  console.log('2. Click "Morning" category');
  console.log('3. Click "Close"');
  console.log('4. Click "Stage"');
  console.log('5. Click "Save & Apply Changes"');
  console.log('6. Verify slots show 6 AM - 12 PM are closed (NOT 12:30 AM - 6 AM)');
  
  await mongoose.disconnect();
}

cleanAndRegenerate().catch(console.error);
