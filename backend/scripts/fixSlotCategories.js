/**
 * Fix Slot Categories - Migration Script
 * 
 * This script fixes slots that have incorrect categories due to timezone bug.
 * The bug was: Using getHours() instead of getUTCHours() during generation,
 * causing UTC+5:30 offset to miscategorize slots.
 * 
 * Example: UTC 1:00 AM became local 6:30 AM, categorized as 'morning' instead of 'offpeak'
 */

const mongoose = require('mongoose');
const { getTimeCategory } = require('../controllers/slotGenerationHelper_utils');

async function fixSlotCategories() {
  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');
    console.log('✅ Connected to MongoDB\n');

    const Slot = require('../models/Slot');

    // Get all slots that might have wrong categories
    const allSlots = await Slot.find({}).select('_id startTime category').lean();
    console.log(`📊 Total slots in database: ${allSlots.length}\n`);

    let fixed = 0;
    let alreadyCorrect = 0;
    const updates = [];

    for (const slot of allSlots) {
      const start = new Date(slot.startTime);
      const utcHour = start.getUTCHours();
      const utcMinute = start.getUTCMinutes();
      
      // Calculate what the category SHOULD be based on UTC time
      const correctCategory = getTimeCategory(utcHour, utcMinute);
      
      if (slot.category !== correctCategory) {
        updates.push({
          updateOne: {
            filter: { _id: slot._id },
            update: { 
              $set: { 
                category: correctCategory,
                'metadata.category': correctCategory // Also update metadata
              }
            }
          }
        });
        fixed++;
        
        if (fixed <= 10) {
          console.log(`🔧 Fix: ${start.toISOString()} (UTC ${utcHour}:${utcMinute.toString().padStart(2, '0')})`);
          console.log(`   Old: ${slot.category} → New: ${correctCategory}`);
        }
      } else {
        alreadyCorrect++;
      }
    }

    if (updates.length > 0) {
      console.log(`\n⚙️  Applying ${updates.length} category fixes...`);
      const result = await Slot.bulkWrite(updates);
      console.log(`✅ Updated ${result.modifiedCount} slots`);
    } else {
      console.log('\n✅ All slots already have correct categories!');
    }

    console.log(`\n📊 Summary:`);
    console.log(`   Fixed: ${fixed} slots`);
    console.log(`   Already correct: ${alreadyCorrect} slots`);
    console.log(`   Total: ${allSlots.length} slots`);

    // Verify the fixes for today's slots
    const todayStart = new Date('2026-01-30T00:00:00.000Z');
    const todayEnd = new Date('2026-01-31T00:00:00.000Z');
    
    const todaySlots = await Slot.find({
      date: { $gte: todayStart, $lt: todayEnd }
    }).select('startTime category status durationMinutes').lean();

    console.log(`\n📅 Today's Slots (2026-01-30) Verification:`);
    const categoryCount = { evening: 0, offpeak: 0, morning: 0, afternoon: 0 };
    const availableByCategory = { evening: 0, offpeak: 0, morning: 0, afternoon: 0 };
    
    todaySlots.forEach(s => {
      if (s.category) {
        categoryCount[s.category]++;
        if (s.status === 'available' && s.durationMinutes === 60) {
          availableByCategory[s.category]++;
        }
      }
    });

    console.log(`   Total slots: ${todaySlots.length}`);
    Object.entries(categoryCount).forEach(([cat, count]) => {
      console.log(`   ${cat}: ${count} slots (${availableByCategory[cat]} 60-min available)`);
    });

    console.log('\n✅ Migration complete!\n');
    process.exit(0);

  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

fixSlotCategories();
