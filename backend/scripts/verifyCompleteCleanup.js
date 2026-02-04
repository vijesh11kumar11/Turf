require('dotenv').config();
const mongoose = require('mongoose');
const SlotRule = require('../models/SlotRule');
const Slot = require('../models/Slot');
const TodaySlotHistory = require('../models/TodaySlotHistory');
const Owner = require('../models/Owner');

async function verifyCompleteCleanup() {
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
    console.log('🔍 VERIFYING COMPLETE CLEANUP');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    // Check ALL SlotRules (any date)
    const allRules = await SlotRule.find({ owner: owner._id }).lean();
    console.log('📋 SLOT RULES:');
    console.log('───────────────────────────────────────────────────────────────────────────');
    console.log(`  Total: ${allRules.length} ${allRules.length === 0 ? '✅ Empty' : '❌ NOT EMPTY'}`);
    
    if (allRules.length > 0) {
      const byDate = {};
      allRules.forEach(r => {
        const dateStart = r.date_start ? new Date(r.date_start).toISOString().split('T')[0] : 'no-date';
        byDate[dateStart] = (byDate[dateStart] || 0) + 1;
      });
      console.log('  By date_start:', byDate);
    }

    // Check ALL Slots (any date)
    const allSlots = await Slot.find({ owner: owner._id }).lean();
    console.log('\n🎰 SLOTS:');
    console.log('───────────────────────────────────────────────────────────────────────────');
    console.log(`  Total: ${allSlots.length} ${allSlots.length === 0 ? '✅ Empty' : '❌ NOT EMPTY'}`);
    
    if (allSlots.length > 0) {
      const byDate = {};
      allSlots.forEach(s => {
        const dateStr = s.date ? new Date(s.date).toISOString().split('T')[0] : 'no-date';
        byDate[dateStr] = (byDate[dateStr] || 0) + 1;
      });
      console.log('  By date:', byDate);
    }

    // Check TodaySlotHistory
    const history = await TodaySlotHistory.find({ owner: owner._id }).lean();
    console.log('\n📚 TODAYSLOTHISTORY:');
    console.log('───────────────────────────────────────────────────────────────────────────');
    console.log(`  Total: ${history.length} ${history.length === 0 ? '✅ Empty (as expected)' : '📦 Archived'}`);
    
    if (history.length > 0) {
      console.log('  Note: Archived slots (this is normal - old slots from previous days)');
      const byDate = {};
      history.forEach(h => {
        const dateStr = h.date ? new Date(h.date).toISOString().split('T')[0] : 'no-date';
        byDate[dateStr] = (byDate[dateStr] || 0) + 1;
      });
      console.log('  By date:', byDate);
    }

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✅ VERIFICATION SUMMARY');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    const isFullyClean = allRules.length === 0 && allSlots.length === 0;

    if (isFullyClean) {
      console.log('🎉 DATABASE IS COMPLETELY CLEAN!');
      console.log('   ✅ No SlotRules from any date');
      console.log('   ✅ No Slots from any date');
      console.log('   ✅ Ready for fresh testing!\n');
    } else {
      console.log('⚠️  DATABASE NOT FULLY CLEAN:');
      console.log(`   SlotRules: ${allRules.length} (should be 0)`);
      console.log(`   Slots: ${allSlots.length} (should be 0)`);
      console.log('\n   Run cleanup again: node scripts/cleanTodayModeData.js\n');
    }

    await mongoose.disconnect();
    console.log('🔌 Disconnected from MongoDB\n');
  } catch (error) {
    console.error('❌ Verification error:', error);
    process.exit(1);
  }
}

verifyCompleteCleanup();
