const mongoose = require('mongoose');
const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');
const Owner = require('../models/Owner');

async function cleanAndPrepare() {
  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');
    console.log('✅ Connected to MongoDB\n');

    const owner = await Owner.findOne({ phone: '3333333333' });
    if (!owner) {
      console.log('❌ Owner not found');
      return;
    }

    const date = new Date('2026-02-03');

    // Delete all slots for Feb 3
    const slotsDeleted = await Slot.deleteMany({
      owner: owner._id,
      date: date
    });
    console.log(`✅ Deleted ${slotsDeleted.deletedCount} slots`);

    // Delete all rules for Feb 3
    const rulesDeleted = await SlotRule.deleteMany({
      owner: owner._id,
      date: date
    });
    console.log(`✅ Deleted ${rulesDeleted.deletedCount} slot rules`);

    console.log('\n✅ Database cleaned! Ready for testing.');
    console.log('\n📋 TESTING STEPS:');
    console.log('=' .repeat(70));
    console.log('1. Refresh frontend (Ctrl+R or reload page)');
    console.log('2. Navigate to Create Slots screen (Today mode)');
    console.log('3. Select Basketball sport');
    console.log('4. Click "Set Base" button and enter ₹22');
    console.log('5. Click "Save & Apply Changes"');
    console.log('6. Click "Close" button');
    console.log('7. Click "Off Peak" button (should highlight offpeak time range 1-6 AM)');
    console.log('8. Click "Save & Apply Changes"');
    console.log('\n🔍 EXPECTED RESULT:');
    console.log('   - All slots from IST 1:00 AM to 5:59 AM should be CLOSED');
    console.log('   - All slots from IST 12:00 AM to 12:59 AM should be AVAILABLE (evening)');
    console.log('   - All other time slots should be AVAILABLE');
    console.log('\n📊 VERIFY:');
    console.log('   Run this after testing:');
    console.log('   node scripts/investigate_offpeak_issue.js');
    console.log('');

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await mongoose.disconnect();
  }
}

cleanAndPrepare();
