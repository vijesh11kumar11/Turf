/**
 * Update existing SlotRules to add metadata.sport field
 * Run this once to fix rules created before metadata field was added
 */

const mongoose = require('mongoose');
const SlotRule = require('../models/SlotRule');
const TurfUnit = require('../models/TurfUnit');

// Connect to MongoDB
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/football-turf-db';

async function updateRuleMetadata() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Find all rules without metadata.sport
    const rulesWithoutMetadata = await SlotRule.find({
      $or: [
        { metadata: { $exists: false } },
        { 'metadata.sport': { $exists: false } }
      ]
    }).populate('units');

    console.log(`📋 Found ${rulesWithoutMetadata.length} rules without metadata.sport`);

    if (rulesWithoutMetadata.length === 0) {
      console.log('✅ All rules already have metadata.sport set!');
      process.exit(0);
    }

    let updated = 0;
    let failed = 0;

    for (const rule of rulesWithoutMetadata) {
      try {
        let sport = 'football'; // default

        // Try to detect sport from units
        if (rule.units && rule.units.length > 0) {
          const unit = rule.units[0];
          if (unit.sportId?.name) {
            sport = unit.sportId.name.toLowerCase();
          } else if (unit.metadata?.sport) {
            sport = unit.metadata.sport.toLowerCase();
          }
        }

        // Update the rule
        rule.metadata = rule.metadata || {};
        rule.metadata.sport = sport;
        await rule.save();

        console.log(`✅ Updated rule ${rule._id}: metadata.sport = "${sport}"`);
        updated++;
      } catch (err) {
        console.error(`❌ Failed to update rule ${rule._id}:`, err.message);
        failed++;
      }
    }

    console.log('\n📊 Summary:');
    console.log(`   Total rules processed: ${rulesWithoutMetadata.length}`);
    console.log(`   ✅ Successfully updated: ${updated}`);
    console.log(`   ❌ Failed: ${failed}`);

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

// Run the update
updateRuleMetadata();
