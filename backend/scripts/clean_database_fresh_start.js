const mongoose = require('mongoose');
const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');

async function cleanDatabase() {
  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');
    console.log('✅ Connected to MongoDB\n');

    // Delete all slots
    const slotsResult = await Slot.deleteMany({});
    console.log(`🗑️  Deleted ${slotsResult.deletedCount} slots`);

    // Delete all slot rules
    const rulesResult = await SlotRule.deleteMany({});
    console.log(`🗑️  Deleted ${rulesResult.deletedCount} slot rules`);

    console.log('\n✅ Database cleaned! Ready for fresh testing.\n');
    console.log('📋 Next steps:');
    console.log('1. Refresh your browser (Ctrl+R or F5)');
    console.log('2. Navigate to Create Slots (Today mode)');
    console.log('3. Select a sport (Badminton or Basketball)');
    console.log('4. Test category selections:');
    console.log('   - Click "Morning" → should highlight 6 AM - 12 PM');
    console.log('   - Click "Close" → mark for closure');
    console.log('   - Click "Save & Apply Changes"');
    console.log('5. Verify closed slots are at correct times (6 AM - 12 PM IST)\n');

  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await mongoose.disconnect();
    console.log('👋 Disconnected from MongoDB');
  }
}

cleanDatabase();
