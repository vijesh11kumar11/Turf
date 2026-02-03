/**
 * Cleanup Old SlotRules and Slots
 * 
 * This script removes all SlotRules and Slots for 2026-01-30 that were created
 * with the buggy timezone conversion, so we can test with fresh rules created
 * using the fixed frontend.
 */

const mongoose = require('mongoose');
const SlotRule = require('../models/SlotRule');
const Slot = require('../models/Slot');

async function cleanup() {
  try {
    // Connect to MongoDB
    await mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');
    console.log('✅ Connected to MongoDB\n');

    const targetDate = new Date('2026-01-30');
    const nextDay = new Date('2026-01-31');

    // Find rules for this date
    const rules = await SlotRule.find({
      specific_date: {
        $gte: targetDate,
        $lt: nextDay
      }
    });

    console.log(`📋 Found ${rules.length} SlotRules for 2026-01-30`);
    
    if (rules.length > 0) {
      console.log('\nRule details:');
      rules.forEach((rule, idx) => {
        console.log(`  Rule ${idx + 1}:`);
        console.log(`    Type: ${rule.rule_type} ${rule.category_name || ''}`);
        console.log(`    Owner: ${rule.owner_id}`);
        console.log(`    Sport: ${rule.sport}`);
        if (rule.time_ranges && rule.time_ranges.length > 0) {
          console.log(`    Time ranges: ${rule.time_ranges.map(r => `${r.start}-${r.end}`).join(', ')}`);
        }
        if (rule.price_per_hour) {
          console.log(`    Price: ₹${rule.price_per_hour}`);
        }
      });

      // Delete rules
      const ruleResult = await SlotRule.deleteMany({
        specific_date: {
          $gte: targetDate,
          $lt: nextDay
        }
      });
      console.log(`\n✅ Deleted ${ruleResult.deletedCount} SlotRules`);
    }

    // Find and delete slots
    const slotCount = await Slot.countDocuments({
      date: {
        $gte: targetDate,
        $lt: nextDay
      }
    });
    
    console.log(`\n📋 Found ${slotCount} Slots for 2026-01-30`);

    if (slotCount > 0) {
      const slotResult = await Slot.deleteMany({
        date: {
          $gte: targetDate,
          $lt: nextDay
        }
      });
      console.log(`✅ Deleted ${slotResult.deletedCount} Slots`);
    }

    console.log('\n✅ Cleanup complete! Database is ready for fresh rule creation.\n');

  } catch (error) {
    console.error('❌ Error during cleanup:', error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

cleanup();
