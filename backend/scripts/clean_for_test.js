const mongoose = require('mongoose');
const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');

async function cleanAndPrepareTest() {
  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');
    console.log('\n🧹 Cleaning database for fresh test...\n');
    
    // Delete all slots for Feb 3
    const slotsDeleted = await Slot.deleteMany({
      date: { $gte: new Date('2026-02-03'), $lt: new Date('2026-02-04') }
    });
    console.log(`✅ Deleted ${slotsDeleted.deletedCount} slots`);
    
    // Delete all rules for Feb 3
    const rulesDeleted = await SlotRule.deleteMany({
      date_start: { $gte: new Date('2026-02-03'), $lt: new Date('2026-02-04') }
    });
    console.log(`✅ Deleted ${rulesDeleted.deletedCount} slot rules`);
    
    console.log('\n✅ Database cleaned! Ready for testing.\n');
    console.log('📋 Next steps:');
    console.log('   1. Restart your frontend (to load the updated code)');
    console.log('   2. Select Basketball');
    console.log('   3. Click "Set Base" ₹22');
    console.log('   4. Click "Save & Apply Changes"');
    console.log('   5. Click "Close" button');
    console.log('   6. Select offpeak time range (1-6 AM)');
    console.log('   7. Click "Save & Apply Changes"');
    console.log('   8. Run: node scripts/verify_categories.js');
    console.log('');
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err);
    process.exit(1);
  }
}

cleanAndPrepareTest();
