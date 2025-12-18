require('dotenv').config();
const mongoose = require('mongoose');
const SlotRule = require('../models/SlotRule');

async function deleteAllSlotRules() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB');

    const result = await SlotRule.deleteMany({});
    console.log(`✅ Deleted ${result.deletedCount} slot rules from database`);

    await mongoose.connection.close();
    console.log('Database connection closed');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error deleting slot rules:', error.message);
    process.exit(1);
  }
}

deleteAllSlotRules();
