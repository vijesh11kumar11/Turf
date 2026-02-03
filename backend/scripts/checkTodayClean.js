/**
 * VERIFY TODAY MODE IS CLEAN
 * Checks both Slot and SlotRule collections for today's data
 */

require('dotenv').config();
const mongoose = require('mongoose');
const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/turf-application';

async function checkTodayClean() {
  try {
    console.log('\n╔══════════════════════════════════════════════════════════════╗');
    console.log('║  🔍 TODAY MODE CLEANUP VERIFICATION                         ║');
    console.log('╚══════════════════════════════════════════════════════════════╝\n');

    // Connect to MongoDB
    console.log('📡 Connecting to MongoDB...');
    console.log(`   URI: ${MONGODB_URI.replace(/\/\/.*@/, '//***@')}\n`);
    
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Get today's date in ISO format (YYYY-MM-DD)
    const today = new Date();
    const todayISO = today.toISOString().slice(0, 10);
    
    // Get start and end of today
    const startOfToday = new Date(today);
    startOfToday.setHours(0, 0, 0, 0);
    
    const endOfToday = new Date(today);
    endOfToday.setHours(23, 59, 59, 999);

    console.log('📅 Today\'s Date:', todayISO);
    console.log('⏰ Start of Today:', startOfToday.toISOString());
    console.log('⏰ End of Today:', endOfToday.toISOString());
    console.log('\n═══════════════════════════════════════════════════════════════\n');

    // ============================================================
    // CHECK 1: Slots Collection for Today
    // ============================================================
    console.log('🔍 CHECK #1: Slots Collection (Today Mode)');
    console.log('─────────────────────────────────────────────────────────────\n');

    // Check using date field (ISO string)
    const slotsByDate = await Slot.find({ date: todayISO }).lean();
    console.log(`📊 Slots with date='${todayISO}': ${slotsByDate.length}`);

    // Check using startTime field (datetime range)
    const slotsByStartTime = await Slot.find({
      startTime: {
        $gte: startOfToday,
        $lte: endOfToday
      }
    }).lean();
    console.log(`📊 Slots with startTime in today's range: ${slotsByStartTime.length}`);

    // Get all today's slots (either method)
    const allTodaySlots = await Slot.find({
      $or: [
        { date: todayISO },
        { startTime: { $gte: startOfToday, $lte: endOfToday } }
      ]
    }).lean();

    console.log(`\n✅ TOTAL Today Slots: ${allTodaySlots.length}`);

    if (allTodaySlots.length > 0) {
      console.log('\n⚠️  SLOTS FOUND - Not Clean!\n');
      
      // Group by sport/stadium
      const groupedSlots = allTodaySlots.reduce((acc, slot) => {
        const key = `${slot.sportName || 'Unknown'} - ${slot.stadiumName || 'Unknown'}`;
        if (!acc[key]) acc[key] = [];
        acc[key].push(slot);
        return acc;
      }, {});

      console.log('📋 Breakdown by Sport/Stadium:');
      Object.entries(groupedSlots).forEach(([key, slots]) => {
        const priced = slots.filter(s => s.price > 0).length;
        const closed = slots.filter(s => s.status === 'closed').length;
        const available = slots.filter(s => s.status === 'available').length;
        console.log(`   ${key}: ${slots.length} total`);
        console.log(`      ├─ Available: ${available}`);
        console.log(`      ├─ Closed: ${closed}`);
        console.log(`      └─ Priced (>0): ${priced}`);
      });

      // Show sample slots
      console.log('\n📝 Sample Slots (first 3):');
      allTodaySlots.slice(0, 3).forEach((slot, idx) => {
        console.log(`   ${idx + 1}. ${slot.sportName} - ${slot.stadiumName} | ${slot.date} ${slot.startTime?.toISOString().slice(11, 16)} | ₹${slot.price} | ${slot.status}`);
      });
    } else {
      console.log('\n✅ NO SLOTS FOUND - Clean!');
    }

    console.log('\n═══════════════════════════════════════════════════════════════\n');

    // ============================================================
    // CHECK 2: SlotRule Collection for Today
    // ============================================================
    console.log('🔍 CHECK #2: SlotRule Collection (Today Mode)');
    console.log('─────────────────────────────────────────────────────────────\n');

    // Check rules with today's date
    const rulesByDate = await SlotRule.find({ date: todayISO }).lean();
    console.log(`📊 SlotRules with date='${todayISO}': ${rulesByDate.length}`);

    // Check rules with effectiveDate
    const rulesByEffectiveDate = await SlotRule.find({
      effectiveDate: {
        $gte: startOfToday,
        $lte: endOfToday
      }
    }).lean();
    console.log(`📊 SlotRules with effectiveDate in today's range: ${rulesByEffectiveDate.length}`);

    // Get all today's rules
    const allTodayRules = await SlotRule.find({
      $or: [
        { date: todayISO },
        { effectiveDate: { $gte: startOfToday, $lte: endOfToday } }
      ]
    }).lean();

    console.log(`\n✅ TOTAL Today SlotRules: ${allTodayRules.length}`);

    if (allTodayRules.length > 0) {
      console.log('\n⚠️  SLOT RULES FOUND - Not Clean!\n');
      
      // Group by action type
      const groupedRules = allTodayRules.reduce((acc, rule) => {
        const action = rule.action || 'UNKNOWN';
        if (!acc[action]) acc[action] = [];
        acc[action].push(rule);
        return acc;
      }, {});

      console.log('📋 Breakdown by Action Type:');
      Object.entries(groupedRules).forEach(([action, rules]) => {
        console.log(`   ${action}: ${rules.length} rules`);
        rules.forEach(rule => {
          const category = rule.metadata?.category || 'none';
          const ranges = rule.time_ranges?.length || 0;
          console.log(`      └─ ${rule.sportName} - ${rule.stadiumName} | ${category} | ${ranges} time ranges`);
        });
      });

      // Show sample rules
      console.log('\n📝 Sample SlotRules (first 3):');
      allTodayRules.slice(0, 3).forEach((rule, idx) => {
        const timeRanges = rule.time_ranges?.map(r => `${r.start}-${r.end}`).join(', ') || 'none';
        console.log(`   ${idx + 1}. ${rule.action} | ${rule.sportName} - ${rule.stadiumName} | ${rule.date} | ${timeRanges}`);
      });
    } else {
      console.log('\n✅ NO SLOT RULES FOUND - Clean!');
    }

    console.log('\n═══════════════════════════════════════════════════════════════\n');

    // ============================================================
    // FINAL VERDICT
    // ============================================================
    console.log('╔══════════════════════════════════════════════════════════════╗');
    console.log('║  📊 FINAL VERDICT                                           ║');
    console.log('╚══════════════════════════════════════════════════════════════╝\n');

    const isClean = allTodaySlots.length === 0 && allTodayRules.length === 0;

    if (isClean) {
      console.log('✅ ✅ ✅  DATABASE IS CLEAN! ✅ ✅ ✅\n');
      console.log('   • 0 Slots for today');
      console.log('   • 0 SlotRules for today');
      console.log('   • Ready for fresh slot generation\n');
      console.log('🚀 You can now create slots in Today Mode safely!\n');
    } else {
      console.log('⚠️  ⚠️  ⚠️  DATABASE NOT CLEAN! ⚠️  ⚠️  ⚠️\n');
      console.log(`   • ${allTodaySlots.length} Slots remaining for today`);
      console.log(`   • ${allTodayRules.length} SlotRules remaining for today\n`);
      console.log('💡 CLEANUP OPTIONS:\n');
      console.log('   Option 1: Use "Reset Today" button in CreateSlots screen');
      console.log('   Option 2: Run cleanup script:');
      console.log('            node scripts/cleanupTodaySlots.js\n');
      console.log('❗ Cleanup before creating new slots to avoid conflicts!\n');
    }

    console.log('═══════════════════════════════════════════════════════════════\n');

    // Close connection
    await mongoose.connection.close();
    console.log('📡 Database connection closed\n');

    // Exit with appropriate code
    process.exit(isClean ? 0 : 1);

  } catch (error) {
    console.error('\n❌ ERROR:', error.message);
    console.error(error);
    await mongoose.connection.close();
    process.exit(1);
  }
}

// Run the check
checkTodayClean();
