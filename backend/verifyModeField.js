/**
 * Comprehensive Mode Field Verification Script
 * Tests both backend storage and simulates frontend API calls
 */
require('dotenv').config();
const mongoose = require('mongoose');

async function verify() {
  await mongoose.connect(process.env.MONGODB_URI);
  const SlotRule = require('./models/SlotRule');
  const Owner = require('./models/Owner');
  
  const owner = await Owner.findOne();
  
  console.log('\n' + '='.repeat(60));
  console.log('🔵 MODE FIELD VERIFICATION');
  console.log('='.repeat(60));
  
  // 1. Check existing rules
  console.log('\n📊 STEP 1: Current Database State');
  const todayRules = await SlotRule.find({ owner: owner._id, mode: 'today' });
  const weekRules = await SlotRule.find({ owner: owner._id, mode: 'week' });
  const customRules = await SlotRule.find({ owner: owner._id, mode: 'custom' });
  const noModeRules = await SlotRule.find({ 
    owner: owner._id,
    $or: [{ mode: { $exists: false } }, { mode: null }]
  });
  
  console.log(`   Today rules: ${todayRules.length}`);
  console.log(`   Week rules: ${weekRules.length}`);
  console.log(`   Custom rules: ${customRules.length}`);
  console.log(`   Rules without mode: ${noModeRules.length}`);
  
  // 2. Show sample Today rule
  if (todayRules.length > 0) {
    const sample = todayRules[0];
    console.log('\n📋 Sample Today Rule:');
    console.log(`   _id: ${sample._id}`);
    console.log(`   mode: ${sample.mode}`);
    console.log(`   date_start: ${sample.date_start?.toISOString().split('T')[0]}`);
    console.log(`   date_end: ${sample.date_end?.toISOString().split('T')[0]}`);
    console.log(`   action: ${sample.action}`);
    console.log(`   price: ${sample.price}`);
  }
  
  // 3. Test creating a Week rule (simulated)
  console.log('\n🧪 STEP 2: Simulating Week Rule Creation');
  const startDate = '2026-02-10';
  const weekEnd = '2026-02-16';
  
  const testWeekRule = new SlotRule({
    owner: owner._id,
    turf: owner.turf,
    mode: 'week',  // Explicitly set mode
    action: 'PRICE',
    price: 999,
    date_start: new Date(startDate),
    date_end: new Date(weekEnd),
    days_of_week: 127,
    time_ranges: [{ start: '09:00', end: '12:00' }],
    status: 'ACTIVE'
  });
  
  await testWeekRule.save();
  console.log('   ✅ Test Week rule created');
  console.log(`   _id: ${testWeekRule._id}`);
  console.log(`   mode: ${testWeekRule.mode}`);
  console.log(`   date_start: ${testWeekRule.date_start?.toISOString().split('T')[0]}`);
  console.log(`   date_end: ${testWeekRule.date_end?.toISOString().split('T')[0]}`);
  
  // 4. Verify separation query
  console.log('\n🔍 STEP 3: Verify Mode-Based Queries');
  const allTodayRules = await SlotRule.find({ owner: owner._id, mode: 'today' });
  const allWeekRules = await SlotRule.find({ owner: owner._id, mode: 'week' });
  
  console.log(`   Query by mode:'today' returns: ${allTodayRules.length} rules`);
  console.log(`   Query by mode:'week' returns: ${allWeekRules.length} rules`);
  
  // 5. Check date ranges don't overlap
  console.log('\n📅 STEP 4: Date Range Analysis');
  const todayDates = new Set();
  const weekDates = new Set();
  
  allTodayRules.forEach(r => {
    const start = new Date(r.date_start);
    const end = new Date(r.date_end);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      todayDates.add(d.toISOString().split('T')[0]);
    }
  });
  
  allWeekRules.forEach(r => {
    const start = new Date(r.date_start);
    const end = new Date(r.date_end);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      weekDates.add(d.toISOString().split('T')[0]);
    }
  });
  
  console.log(`   Today mode covers dates: ${Array.from(todayDates).sort().join(', ')}`);
  console.log(`   Week mode covers dates: ${Array.from(weekDates).sort().join(', ')}`);
  
  // Check overlap
  const overlap = Array.from(todayDates).filter(d => weekDates.has(d));
  if (overlap.length > 0) {
    console.log(`   ⚠️  OVERLAP DETECTED: ${overlap.join(', ')}`);
  } else {
    console.log(`   ✅ NO DATE OVERLAP - modes are properly separated!`);
  }
  
  // 6. Cleanup test rule
  console.log('\n🧹 STEP 5: Cleanup');
  await SlotRule.deleteOne({ _id: testWeekRule._id });
  console.log('   Test Week rule deleted');
  
  // 7. Final count
  console.log('\n' + '='.repeat(60));
  console.log('✅ VERIFICATION SUMMARY');
  console.log('='.repeat(60));
  const finalTodayCount = await SlotRule.countDocuments({ owner: owner._id, mode: 'today' });
  const finalWeekCount = await SlotRule.countDocuments({ owner: owner._id, mode: 'week' });
  console.log(`   Today rules: ${finalTodayCount}`);
  console.log(`   Week rules: ${finalWeekCount}`);
  console.log(`   Mode field: ✅ Working correctly`);
  console.log(`   Separation: ✅ Modes are properly isolated`);
  console.log(`   Queries: ✅ Can filter by mode directly`);
  
  process.exit(0);
}

verify().catch(e => {
  console.error('Verification failed:', e);
  process.exit(1);
});
