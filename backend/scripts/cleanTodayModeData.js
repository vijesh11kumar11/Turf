require('dotenv').config();
const mongoose = require('mongoose');
const SlotRule = require('../models/SlotRule');
const Slot = require('../models/Slot');
const Owner = require('../models/Owner');
const TurfUnit = require('../models/TurfUnit');

/**
 * CLEANUP SCRIPT: Clean Today Mode Data
 * 
 * Removes all SlotRules and Slots to start fresh
 */

async function cleanTodayModeData() {
  try {
    console.log('🔄 Connecting to MongoDB...\n');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    const owner = await Owner.findOne({ phone: '3333333333' });
    if (!owner) {
      console.log('❌ Owner not found');
      return;
    }

    console.log(`👤 Owner: ${owner.username} (${owner.ownerId})\n`);

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🧹 CLEANING TODAY MODE DATA');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    // Check what exists before cleanup
    console.log('📊 BEFORE CLEANUP:');
    console.log('───────────────────────────────────────────────────────────────────────────');
    
    const existingRules = await SlotRule.find({ owner: owner._id }).lean();
    const existingSlots = await Slot.find({ owner: owner._id }).lean();
    
    console.log(`  SlotRules: ${existingRules.length}`);
    console.log(`  Slots: ${existingSlots.length}`);
    
    if (existingRules.length > 0) {
      const rulesByCategory = {};
      existingRules.forEach(r => {
        const cat = r.metadata?.category || 'unknown';
        rulesByCategory[cat] = (rulesByCategory[cat] || 0) + 1;
      });
      console.log('  Rules by category:', rulesByCategory);
    }

    if (existingSlots.length > 0) {
      const slotsByDate = {};
      existingSlots.forEach(s => {
        const dateStr = s.date ? new Date(s.date).toISOString().split('T')[0] : 'no-date';
        slotsByDate[dateStr] = (slotsByDate[dateStr] || 0) + 1;
      });
      console.log('  Slots by date:', slotsByDate);
    }

    console.log('\n🗑️  DELETING DATA:');
    console.log('───────────────────────────────────────────────────────────────────────────');

    // Delete all SlotRules for this owner
    console.log('  Deleting SlotRules...');
    const rulesDeleted = await SlotRule.deleteMany({ owner: owner._id });
    console.log(`  ✅ Deleted ${rulesDeleted.deletedCount} SlotRules`);

    // Delete all Slots for this owner
    console.log('  Deleting Slots...');
    const slotsDeleted = await Slot.deleteMany({ owner: owner._id });
    console.log(`  ✅ Deleted ${slotsDeleted.deletedCount} Slots`);

    console.log('\n✅ AFTER CLEANUP:');
    console.log('───────────────────────────────────────────────────────────────────────────');
    
    const remainingRules = await SlotRule.find({ owner: owner._id }).lean();
    const remainingSlots = await Slot.find({ owner: owner._id }).lean();
    
    console.log(`  SlotRules: ${remainingRules.length} ${remainingRules.length === 0 ? '✅' : '⚠️'}`);
    console.log(`  Slots: ${remainingSlots.length} ${remainingSlots.length === 0 ? '✅' : '⚠️'}`);

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✅ CLEANUP COMPLETE');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    console.log('📋 SUMMARY:');
    console.log(`  • Deleted ${rulesDeleted.deletedCount} SlotRules`);
    console.log(`  • Deleted ${slotsDeleted.deletedCount} Slots`);
    console.log('  • Database is now clean and ready for fresh testing ✅\n');

    console.log('🎯 NEXT STEPS:');
    console.log('  1. Refresh your CreateSlots screen in the app');
    console.log('  2. Start testing the category preservation fix:');
    console.log('     a) Set base price ₹300 → Save');
    console.log('     b) Set offpeak CLOSE 1-6 AM → Save');
    console.log('     c) Set evening ₹1333 6 PM-12 AM → Save');
    console.log('  3. All 3 categories should coexist! ✅\n');

    await mongoose.disconnect();
    console.log('🔌 Disconnected from MongoDB\n');
  } catch (error) {
    console.error('❌ Cleanup error:', error);
    process.exit(1);
  }
}

cleanTodayModeData();
