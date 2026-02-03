/**
 * Database Cleanup Script
 * Deletes all Slot and SlotRule documents
 */

const mongoose = require('mongoose');
require('dotenv').config();

const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/football-turf-db';

async function cleanDatabase() {
  try {
    console.log('🔌 Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected\n');
    
    console.log('🗑️  Starting database cleanup...\n');
    
    // Delete all slots
    const slotsResult = await Slot.deleteMany({});
    console.log('✅ Deleted', slotsResult.deletedCount, 'Slot documents');
    
    // Delete all slot rules
    const rulesResult = await SlotRule.deleteMany({});
    console.log('✅ Deleted', rulesResult.deletedCount, 'SlotRule documents');
    
    console.log('\n🎉 Database cleaned successfully!');
    console.log('📊 Summary:');
    console.log('   Total Slots deleted:', slotsResult.deletedCount);
    console.log('   Total Rules deleted:', rulesResult.deletedCount);
    console.log('\n💡 Next steps:');
    console.log('   1. Restart frontend (npm start)');
    console.log('   2. Go to Create Slots screen');
    console.log('   3. Test the timezone fix with basketball offpeak scenario');
    
    await mongoose.disconnect();
    console.log('\n✅ Disconnected from MongoDB');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

cleanDatabase();
