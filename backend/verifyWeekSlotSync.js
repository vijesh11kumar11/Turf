/**
 * Verify Week Mode Slot Sync
 * Tests that Week mode properly creates both SlotRules AND Slot documents
 */
require('dotenv').config();
const mongoose = require('mongoose');

async function verify() {
  await mongoose.connect(process.env.MONGODB_URI);
  const SlotRule = require('./models/SlotRule');
  const Slot = require('./models/Slot');
  const Owner = require('./models/Owner');
  
  const owner = await Owner.findOne();
  
  console.log('\n' + '='.repeat(60));
  console.log('🔵 WEEK MODE SLOT SYNC VERIFICATION');
  console.log('='.repeat(60));
  
  // Check SlotRules by mode
  const todayRules = await SlotRule.countDocuments({ owner: owner._id, mode: 'today' });
  const weekRules = await SlotRule.countDocuments({ owner: owner._id, mode: 'week' });
  
  console.log('\n📋 SLOT RULES:');
  console.log(`   Today mode rules: ${todayRules}`);
  console.log(`   Week mode rules: ${weekRules}`);
  
  // Check Slot documents
  const todayDate = new Date().toISOString().split('T')[0];
  const weekStartDate = '2025-02-10';
  const weekEndDate = '2025-02-16';
  
  // Today slots
  const todayDateStart = new Date(todayDate + 'T00:00:00.000Z');
  const todayDateEnd = new Date(todayDate + 'T23:59:59.999Z');
  const todaySlots = await Slot.countDocuments({
    owner: owner._id,
    date: { $gte: todayDateStart, $lte: todayDateEnd }
  });
  
  console.log('\n📦 SLOT DOCUMENTS:');
  console.log(`   Today (${todayDate}) slots: ${todaySlots}`);
  
  // Week range slots  
  const weekStart = new Date(weekStartDate + 'T00:00:00.000Z');
  const weekEnd = new Date(weekEndDate + 'T23:59:59.999Z');
  const weekSlots = await Slot.countDocuments({
    owner: owner._id,
    date: { $gte: weekStart, $lte: weekEnd }
  });
  
  console.log(`   Week (${weekStartDate} to ${weekEndDate}) slots: ${weekSlots}`);
  
  // Get date distribution for week range
  const weekSlotDates = await Slot.aggregate([
    {
      $match: {
        owner: owner._id,
        date: { $gte: weekStart, $lte: weekEnd }
      }
    },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$date', timezone: 'UTC' } },
        count: { $sum: 1 }
      }
    },
    { $sort: { _id: 1 } }
  ]);
  
  if (weekSlotDates.length > 0) {
    console.log('\n📅 WEEK SLOT DISTRIBUTION:');
    weekSlotDates.forEach(d => {
      console.log(`   ${d._id}: ${d.count} slots`);
    });
  }
  
  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('📊 SUMMARY');
  console.log('='.repeat(60));
  
  if (weekRules > 0 && weekSlots > 0) {
    console.log('✅ Week mode: Both SlotRules AND Slot documents exist');
    console.log('   → Sync is working correctly!');
  } else if (weekRules > 0 && weekSlots === 0) {
    console.log('⚠️  Week mode: SlotRules exist but NO Slot documents');
    console.log('   → Sync may not be working - need to test with frontend');
  } else if (weekRules === 0) {
    console.log('📝 Week mode: No rules created yet');
    console.log('   → Test by using Week mode in frontend and clicking Save & Apply');
  }
  
  process.exit(0);
}

verify().catch(e => {
  console.error('Verification failed:', e);
  process.exit(1);
});
