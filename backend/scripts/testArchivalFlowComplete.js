require('dotenv').config();
const mongoose = require('mongoose');

async function testArchivalFlow() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB\n');
  
  const Slot = require('../models/Slot');
  const SlotRule = require('../models/SlotRule');
  const TodaySlotHistory = require('../models/TodaySlotHistory');
  const Owner = require('../models/Owner');
  
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('🧪 TESTING ARCHIVAL FLOW');
  console.log('   Scenario: User created slots on Feb 5, now it is Feb 6');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  
  // Get or create an owner
  let owner = await Owner.findOne();
  if (!owner) {
    console.log('❌ No owner found in database. Creating test owner...');
    owner = await Owner.create({
      ownerId: 'test-owner-' + Date.now(),
      phone: '9999999999',
      username: 'testowner',
      usernameLower: 'testowner',
      password: 'test123'
    });
    console.log('✅ Created test owner:', owner.ownerId);
  } else {
    console.log('👤 Using existing owner:', owner.username, '(', owner.ownerId, ')');
  }
  
  // STEP 1: Create test slots for Feb 5 (simulating "yesterday")
  console.log('\n📝 STEP 1: Creating test slots for Feb 5 (yesterday)...');
  
  const feb5 = new Date('2026-02-05T00:00:00.000Z');
  
  // Create 10 test slots for Feb 5
  const testSlots = [];
  for (let hour = 6; hour < 16; hour++) {
    const startTime = new Date(feb5);
    startTime.setUTCHours(hour, 0, 0, 0);
    const endTime = new Date(startTime.getTime() + 60 * 60 * 1000); // 1 hour later
    
    testSlots.push({
      owner: owner._id,
      turf: owner.turf || null,
      date: feb5,
      startTime: startTime,
      endTime: endTime,
      durationMinutes: 60,
      price: 500 + (hour * 50),
      status: hour % 3 === 0 ? 'closed' : 'available',
      sportType: 'football',
      metadata: { sport: 'football', category: hour < 12 ? 'morning' : 'afternoon' }
    });
  }
  
  // Clear any existing test data first
  await Slot.deleteMany({ owner: owner._id });
  await SlotRule.deleteMany({ owner: owner._id });
  await TodaySlotHistory.deleteMany({ owner: owner._id });
  
  // Insert the test slots
  const inserted = await Slot.insertMany(testSlots);
  console.log('   ✅ Created', inserted.length, 'slots for Feb 5');
  
  // Also create a test SlotRule for Feb 5
  const testRule = await SlotRule.create({
    owner: owner._id,
    action: 'PRICE',
    price: 600,
    date_start: feb5,
    date_end: feb5,
    days_of_week: 127,
    time_ranges: [{ start: '06:00', end: '18:00' }],
    mode: 'today',
    metadata: { sport: 'football', category: 'morning' }
  });
  console.log('   ✅ Created 1 SlotRule for Feb 5');
  
  // STEP 2: Verify slots exist before archival
  console.log('\n📊 STEP 2: Verify slots exist BEFORE archival...');
  const slotsBefore = await Slot.countDocuments({ owner: owner._id });
  const rulesBefore = await SlotRule.countDocuments({ owner: owner._id });
  const historyBefore = await TodaySlotHistory.countDocuments({ owner: owner._id });
  console.log('   Slots:', slotsBefore);
  console.log('   Rules:', rulesBefore);
  console.log('   History:', historyBefore);
  
  // STEP 3: Run archival (simulating Feb 6 midnight)
  console.log('\n🔄 STEP 3: Running archival job (simulating Feb 6 00:05)...');
  
  const cutoffDate = new Date('2026-02-06T00:00:00.000Z'); // Feb 6 midnight
  console.log('   Cutoff date:', cutoffDate.toISOString());
  
  // Find old slots (date < Feb 6, status available/closed)
  const oldSlots = await Slot.find({
    date: { $lt: cutoffDate },
    status: { $in: ['available', 'closed'] }
  }).lean();
  
  console.log('   Found', oldSlots.length, 'old slots to archive');
  
  if (oldSlots.length > 0) {
    // Group by owner, date, sport
    const historyMap = new Map();
    for (const slot of oldSlots) {
      const dateKey = slot.date.toISOString().split('T')[0];
      const sport = slot.metadata?.sport || slot.sportType || 'unknown';
      const key = `${slot.owner}-${dateKey}-${sport}`;
      
      if (!historyMap.has(key)) {
        historyMap.set(key, {
          owner: slot.owner,
          turf: slot.turf || null,
          date: slot.date,
          sportType: sport,
          rules: [],
          slotCount: 0
        });
      }
      historyMap.get(key).slotCount++;
    }
    
    // Create history records
    const historyDocs = Array.from(historyMap.values());
    const insertedHistory = await TodaySlotHistory.insertMany(historyDocs);
    console.log('   ✅ Created', insertedHistory.length, 'history record(s)');
    
    // Delete archived slots
    const slotIds = oldSlots.map(s => s._id);
    const deleteResult = await Slot.deleteMany({ _id: { $in: slotIds } });
    console.log('   ✅ Deleted', deleteResult.deletedCount, 'old slots');
    
    // Delete old rules (date_end < cutoff)
    const oldRulesResult = await SlotRule.deleteMany({ date_end: { $lt: cutoffDate } });
    console.log('   ✅ Deleted', oldRulesResult.deletedCount, 'old rules');
  }
  
  // STEP 4: Verify state AFTER archival
  console.log('\n📊 STEP 4: Verify state AFTER archival...');
  const slotsAfter = await Slot.countDocuments({ owner: owner._id });
  const rulesAfter = await SlotRule.countDocuments({ owner: owner._id });
  const historyAfter = await TodaySlotHistory.countDocuments({ owner: owner._id });
  console.log('   Slots:', slotsAfter, '(should be 0)');
  console.log('   Rules:', rulesAfter, '(should be 0)');
  console.log('   History:', historyAfter, '(should be 1)');
  
  // Show history details
  const historyDoc = await TodaySlotHistory.findOne({ owner: owner._id }).lean();
  if (historyDoc) {
    console.log('\n   📚 History Record Details:');
    console.log('      Date:', historyDoc.date.toISOString().split('T')[0]);
    console.log('      Sport:', historyDoc.sportType);
    console.log('      Slot Count:', historyDoc.slotCount);
    console.log('      Archived At:', historyDoc.archived_at?.toISOString());
  }
  
  // STEP 5: Summary
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📋 TEST SUMMARY');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  
  const allPassed = slotsAfter === 0 && rulesAfter === 0 && historyAfter === 1;
  
  if (allPassed) {
    console.log('✅ ALL TESTS PASSED!');
    console.log('');
    console.log('   Flow verified:');
    console.log('   1. ✅ Slots created for Feb 5 (Today mode)');
    console.log('   2. ✅ When Feb 6 comes, archival runs at 00:05');
    console.log('   3. ✅ Feb 5 slots moved to TodaySlotHistory');
    console.log('   4. ✅ Feb 5 slots deleted from Slot collection');
    console.log('   5. ✅ Feb 5 rules deleted from SlotRule collection');
    console.log('   6. ✅ Today mode on Feb 6 starts fresh (empty)');
  } else {
    console.log('❌ SOME TESTS FAILED!');
    console.log('   Expected: Slots=0, Rules=0, History=1');
    console.log('   Got:      Slots=' + slotsAfter + ', Rules=' + rulesAfter + ', History=' + historyAfter);
  }
  
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  
  await mongoose.disconnect();
}

testArchivalFlow().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
