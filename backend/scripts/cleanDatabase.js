const mongoose = require('mongoose');
require('dotenv').config();

const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');
const TodaySlotHistory = require('../models/TodaySlotHistory');

async function cleanDatabase() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Delete all slots
    console.log('🗑️  Deleting all Slot documents...');
    const slotsResult = await Slot.deleteMany({});
    console.log(`   ✅ Deleted ${slotsResult.deletedCount} slots\n`);

    // Delete all slot rules
    console.log('🗑️  Deleting all SlotRule documents...');
    const rulesResult = await SlotRule.deleteMany({});
    console.log(`   ✅ Deleted ${rulesResult.deletedCount} rules\n`);

    // Delete all today slot history
    console.log('🗑️  Deleting all TodaySlotHistory documents...');
    const historyResult = await TodaySlotHistory.deleteMany({});
    console.log(`   ✅ Deleted ${historyResult.deletedCount} history records\n`);

    console.log('🎉 Database cleaned successfully!');
    console.log('\nSummary:');
    console.log(`   - Slots deleted: ${slotsResult.deletedCount}`);
    console.log(`   - Rules deleted: ${rulesResult.deletedCount}`);
    console.log(`   - History deleted: ${historyResult.deletedCount}`);

  } catch (error) {
    console.error('❌ Error cleaning database:', error);
  } finally {
    await mongoose.connection.close();
    console.log('\n🔌 MongoDB connection closed');
    process.exit(0);
  }
}

cleanDatabase();
