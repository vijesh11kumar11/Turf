/**
 * Delete All Today Mode Data - Fresh Start Script
 * 
 * This script removes ALL slot rules and slots from the database
 * so you can start with a clean slate for testing.
 * 
 * Usage: node scripts/delete_all_today_data.js
 */

require('dotenv').config();
const mongoose = require('mongoose');

async function deleteAllTodayData() {
  try {
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🗑️  DELETE ALL TODAY MODE DATA');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    // Connect to MongoDB
    console.log('📡 Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to database:', mongoose.connection.db.databaseName);
    console.log('');

    // Load models
    const Owner = require('../models/Owner');
    const Slot = require('../models/Slot');
    const SlotRule = require('../models/SlotRule');

    // Count before deletion
    console.log('📊 Counting existing data...');
    const rulesCount = await SlotRule.countDocuments();
    const slotsCount = await Slot.countDocuments();
    console.log(`   • Slot Rules: ${rulesCount}`);
    console.log(`   • Slots: ${slotsCount}`);
    console.log('');

    if (rulesCount === 0 && slotsCount === 0) {
      console.log('✅ Database is already empty - nothing to delete!');
      console.log('');
      await mongoose.connection.close();
      return;
    }

    // Show what will be deleted
    console.log('⚠️  WARNING: This will delete:');
    console.log(`   • ${rulesCount} slot rules`);
    console.log(`   • ${slotsCount} slots`);
    console.log('');
    console.log('🚀 Proceeding with deletion in 2 seconds...');
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Delete all slot rules
    console.log('🗑️  Deleting all slot rules...');
    const rulesResult = await SlotRule.deleteMany({});
    console.log(`✅ Deleted ${rulesResult.deletedCount} slot rules`);
    console.log('');

    // Delete all slots
    console.log('🗑️  Deleting all slots...');
    const slotsResult = await Slot.deleteMany({});
    console.log(`✅ Deleted ${slotsResult.deletedCount} slots`);
    console.log('');

    // Verify deletion
    console.log('✅ Verifying deletion...');
    const remainingRules = await SlotRule.countDocuments();
    const remainingSlots = await Slot.countDocuments();
    console.log(`   • Remaining Slot Rules: ${remainingRules}`);
    console.log(`   • Remaining Slots: ${remainingSlots}`);
    console.log('');

    if (remainingRules === 0 && remainingSlots === 0) {
      console.log('🎉 SUCCESS! Database is now clean and ready for fresh testing!');
      console.log('');
      console.log('📝 Next steps:');
      console.log('   1. Go to frontend Today mode');
      console.log('   2. Create new price/close rules');
      console.log('   3. Click "Save Changes"');
      console.log('   4. Run: node scripts/verify_today_mode_storage.js');
      console.log('   5. See your new rules in the database!');
    } else {
      console.log('⚠️  Warning: Some data still remains in database');
    }
    console.log('');

    await mongoose.connection.close();
    console.log('👋 Disconnected from database\n');

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

// Run the deletion
deleteAllTodayData();
