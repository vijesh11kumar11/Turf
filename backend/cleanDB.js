const mongoose = require('mongoose');
require('./models/Slot');
require('./models/SlotRule');
require('./models/Owner');
require('./models/TodaySlotHistory');

const Slot = mongoose.model('Slot');
const SlotRule = mongoose.model('SlotRule');
const Owner = mongoose.model('Owner');
const TodaySlotHistory = mongoose.model('TodaySlotHistory');

async function cleanup() {
  console.log('═══════════════════════════════════════════════');
  console.log('   DATABASE CLEANUP - football-turf-db');
  console.log('═══════════════════════════════════════════════\n');
  
  await mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');
  console.log('Connected to football-turf-db\n');
  
  // Check current state
  console.log('1️⃣ CURRENT STATE:');
  console.log('─────────────────────────────────────────────────');
  const slotCount = await Slot.countDocuments();
  const ruleCount = await SlotRule.countDocuments();
  const ownerCount = await Owner.countDocuments();
  const historyCount = await TodaySlotHistory.countDocuments();
  
  console.log('   Slots:', slotCount);
  console.log('   SlotRules:', ruleCount);
  console.log('   Owners:', ownerCount);
  console.log('   TodaySlotHistory:', historyCount);
  
  // Clean slots and rules (keep owners)
  console.log('\n2️⃣ CLEANING (keeping owners):');
  console.log('─────────────────────────────────────────────────');
  
  const deletedSlots = await Slot.deleteMany({});
  console.log('   ✅ Deleted', deletedSlots.deletedCount, 'slots');
  
  const deletedRules = await SlotRule.deleteMany({});
  console.log('   ✅ Deleted', deletedRules.deletedCount, 'slot rules');
  
  const deletedHistory = await TodaySlotHistory.deleteMany({});
  console.log('   ✅ Deleted', deletedHistory.deletedCount, 'history entries');
  
  // Final state
  console.log('\n3️⃣ FINAL STATE:');
  console.log('─────────────────────────────────────────────────');
  console.log('   Slots:', await Slot.countDocuments());
  console.log('   SlotRules:', await SlotRule.countDocuments());
  console.log('   Owners:', await Owner.countDocuments(), '(preserved)');
  console.log('   TodaySlotHistory:', await TodaySlotHistory.countDocuments());
  
  console.log('\n═══════════════════════════════════════════════');
  console.log('   ✅ CLEANUP COMPLETE - Ready for fresh test');
  console.log('═══════════════════════════════════════════════\n');
  
  await mongoose.disconnect();
  process.exit(0);
}

cleanup().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
