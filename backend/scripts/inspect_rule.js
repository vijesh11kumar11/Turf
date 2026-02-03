const mongoose = require('mongoose');
const SlotRule = require('../models/SlotRule');

async function inspectRule() {
  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');
    console.log('\n✅ Connected to MongoDB\n');

    // Get one specific rule by ID from the logs
    const ruleId = '69818fd465adfe98238519bb'; // CLOSE rule for Court 1
    
    const rule = await SlotRule.findById(ruleId).lean();
    
    if (!rule) {
      console.log(`❌ Rule ${ruleId} not found`);
      await mongoose.disconnect();
      process.exit(0);
    }

    console.log('📋 RAW RULE DATA:\n');
    console.log(JSON.stringify(rule, null, 2));
    
    console.log('\n\n🔍 TIME_RANGES ANALYSIS:\n');
    if (rule.time_ranges && Array.isArray(rule.time_ranges)) {
      console.log(`  Total ranges: ${rule.time_ranges.length}`);
      rule.time_ranges.forEach((range, idx) => {
        console.log(`\n  Range #${idx + 1}:`);
        console.log(`    Raw object:`, range);
        console.log(`    Type: ${typeof range}`);
        console.log(`    Keys: ${Object.keys(range || {}).join(', ')}`);
        console.log(`    start:`, range?.start);
        console.log(`    end:`, range?.end);
        console.log(`    start_hour:`, range?.start_hour);
        console.log(`    start_minute:`, range?.start_minute);
        console.log(`    end_hour:`, range?.end_hour);
        console.log(`    end_minute:`, range?.end_minute);
      });
    } else {
      console.log(`  ❌ time_ranges is not an array or is missing`);
    }

    await mongoose.disconnect();
    console.log('\n✅ Disconnected from MongoDB\n');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err);
    process.exit(1);
  }
}

inspectRule();
