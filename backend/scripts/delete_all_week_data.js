require('dotenv').config();
const mongoose = require('mongoose');
const SlotRule = require('../models/SlotRule');
const Slot = require('../models/Slot');

async function deleteAllWeekData() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB');

    // Delete all slot rules (week mode configuration)
    const rulesResult = await SlotRule.deleteMany({});
    console.log(`✅ Deleted ${rulesResult.deletedCount} slot rules`);

    // Delete all generated slots
    const slotsResult = await Slot.deleteMany({});
    console.log(`✅ Deleted ${slotsResult.deletedCount} generated slots`);

    console.log('\n📊 Summary:');
    console.log(`   - Slot Rules (week configurations): ${rulesResult.deletedCount}`);
    console.log(`   - Generated Slots: ${slotsResult.deletedCount}`);
    console.log(`   - Total deleted: ${rulesResult.deletedCount + slotsResult.deletedCount}`);

    await mongoose.connection.close();
    console.log('\nDatabase connection closed');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

deleteAllWeekData();
