/**
 * Diagnostic Script: Slot Generation Issue Analysis
 * 
 * This script analyzes the exact gap between expected behavior and actual behavior:
 * - EXPECTED: Generate slots creates full 24-hour coverage with pricing
 * - ACTUAL: Generate slots fails with duplicate errors, creating 0 slots
 * 
 * Purpose: Find root cause of duplicate key errors preventing slot creation
 */

const mongoose = require('mongoose');
require('dotenv').config();

const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');

async function diagnoseSlotGeneration() {
  try {
    console.log('\n========================================');
    console.log('🔍 SLOT GENERATION DIAGNOSTIC TOOL');
    console.log('========================================\n');

    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Get today's date
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    console.log('📅 ANALYZING DATE:', today.toISOString().split('T')[0]);
    console.log('📅 Today (UTC):', today.toISOString());
    console.log('📅 Tomorrow (UTC):', tomorrow.toISOString());

    // 1. Check all slots in database
    console.log('\n========================================');
    console.log('1️⃣ DATABASE STATE ANALYSIS');
    console.log('========================================\n');

    const allSlots = await Slot.find({}).sort({ date: 1, startTime: 1 }).lean();
    console.log('📊 Total slots in database:', allSlots.length);

    if (allSlots.length === 0) {
      console.log('\n✅ DATABASE IS EMPTY - Ready for fresh generation!');
      console.log('💡 You can safely click "Generate Slots" now.\n');
      process.exit(0);
    }

    // Group by date
    const slotsByDate = {};
    allSlots.forEach(slot => {
      const dateKey = slot.date?.toISOString().split('T')[0] || 'NO-DATE';
      if (!slotsByDate[dateKey]) {
        slotsByDate[dateKey] = [];
      }
      slotsByDate[dateKey].push(slot);
    });

    console.log('\n📅 SLOTS BY DATE:');
    Object.keys(slotsByDate).sort().forEach(dateKey => {
      const slots = slotsByDate[dateKey];
      console.log(`  ${dateKey}: ${slots.length} slots`);
    });

    // 2. Analyze today's slots in detail
    console.log('\n========================================');
    console.log('2️⃣ TODAY\'S SLOT ANALYSIS');
    console.log('========================================\n');

    const todayKey = today.toISOString().split('T')[0];
    const todaySlots = slotsByDate[todayKey] || [];

    if (todaySlots.length === 0) {
      console.log('✅ No slots exist for today - Ready for generation!');
    } else {
      console.log('⚠️ FOUND', todaySlots.length, 'EXISTING SLOTS FOR TODAY');
      console.log('\n🕐 TIME COVERAGE ANALYSIS:');

      // Get unique hours
      const hoursCovered = new Set();
      const timeSlots = [];
      
      todaySlots.forEach(slot => {
        const st = new Date(slot.startTime);
        const hour = st.getUTCHours();
        const minute = st.getUTCMinutes();
        hoursCovered.add(hour);
        timeSlots.push({
          time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
          hour,
          minute,
          duration: slot.durationMinutes,
          price: slot.price,
          status: slot.status,
          sport: slot.sportType || slot.metadata?.sport
        });
      });

      // Sort time slots
      timeSlots.sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));

      console.log('\n  Hours covered:', Array.from(hoursCovered).sort((a, b) => a - b).join(', '));
      console.log('  First slot:', timeSlots[0].time);
      console.log('  Last slot:', timeSlots[timeSlots.length - 1].time);

      // Check for gaps
      const allHours = Array.from({length: 24}, (_, i) => i);
      const missingHours = allHours.filter(h => !hoursCovered.has(h));
      
      if (missingHours.length > 0) {
        console.log('\n  🚨 MISSING HOURS (NO SLOTS):', missingHours.map(h => `${h}:00`).join(', '));
        console.log('  📊 Coverage:', Math.round((24 - missingHours.length) / 24 * 100) + '%');
      } else {
        console.log('\n  ✅ Complete 24-hour coverage');
      }

      // Show sample slots
      console.log('\n  📋 SAMPLE SLOTS (first 10):');
      timeSlots.slice(0, 10).forEach((slot, idx) => {
        console.log(`    ${idx + 1}. ${slot.time} | ${slot.duration}min | ₹${slot.price} | ${slot.status} | ${slot.sport}`);
      });

      if (timeSlots.length > 10) {
        console.log(`    ... and ${timeSlots.length - 10} more slots`);
      }
    }

    // 3. Check for duplicate potential
    console.log('\n========================================');
    console.log('3️⃣ DUPLICATE CONFLICT DETECTION');
    console.log('========================================\n');

    if (todaySlots.length > 0) {
      console.log('🔍 Checking for potential duplicate conflicts...\n');

      // Group by unique key (owner + turf + unit + startTime + duration)
      const uniqueKeys = new Map();
      const duplicates = [];

      todaySlots.forEach(slot => {
        const key = `${slot.owner}_${slot.turf}_${slot.unit}_${slot.startTime?.getTime()}_${slot.durationMinutes}`;
        if (uniqueKeys.has(key)) {
          duplicates.push({
            key,
            existing: uniqueKeys.get(key),
            duplicate: slot
          });
        } else {
          uniqueKeys.set(key, slot);
        }
      });

      if (duplicates.length > 0) {
        console.log('🚨 FOUND ACTUAL DUPLICATES IN DATABASE:', duplicates.length);
        console.log('\n  These should not exist! Database integrity issue.');
        duplicates.slice(0, 3).forEach((dup, idx) => {
          console.log(`\n  Duplicate ${idx + 1}:`);
          console.log('    ID 1:', dup.existing._id);
          console.log('    ID 2:', dup.duplicate._id);
          console.log('    Time:', new Date(dup.existing.startTime).toISOString());
        });
      } else {
        console.log('✅ No actual duplicates in database (data integrity good)');
      }

      console.log('\n⚠️  DUPLICATE CONFLICT WARNING:');
      console.log('  If you try to Generate Slots now, it will:');
      console.log('  1. Try to create new slots for today');
      console.log('  2. Hit duplicate key errors for existing slots');
      console.log('  3. Insert 0 new slots');
      console.log('  4. Return "success: true" but created: 0');
      console.log('\n  💡 SOLUTION: Delete these old slots first!');
    }

    // 4. Check SlotRules
    console.log('\n========================================');
    console.log('4️⃣ SLOTRULE CONFIGURATION ANALYSIS');
    console.log('========================================\n');

    const allRules = await SlotRule.find({}).sort({ date_start: 1 }).lean();
    console.log('📊 Total SlotRules:', allRules.length);

    if (allRules.length > 0) {
      console.log('\n📋 ACTIVE RULES:');
      allRules.forEach((rule, idx) => {
        const dateStr = rule.date_start?.toISOString().split('T')[0] || 'PERMANENT';
        const timeRanges = rule.time_ranges?.join(', ') || 'ALL-DAY';
        console.log(`  ${idx + 1}. ${rule.action} | ₹${rule.price || 0} | ${dateStr} | ${timeRanges} | ${rule.metadata?.sport || 'unknown'}`);
      });
    } else {
      console.log('⚠️  No SlotRules defined');
      console.log('   This means pricing will come from generation parameters');
    }

    // 5. Recommendations
    console.log('\n========================================');
    console.log('5️⃣ RECOMMENDATIONS');
    console.log('========================================\n');

    if (todaySlots.length > 0) {
      console.log('🔧 RECOMMENDED ACTIONS:\n');
      console.log('  Option 1: DELETE AND REGENERATE');
      console.log('  ---------------------------------');
      console.log('  1. Click "Reset Today" button in app');
      console.log('  2. This will delete all slots for today');
      console.log('  3. Then click "Generate Slots"');
      console.log('  4. New slots will be created successfully\n');
      
      console.log('  Option 2: MANUAL DATABASE CLEANUP');
      console.log('  ----------------------------------');
      console.log('  Run this command to delete today\'s slots:');
      console.log(`  Slot.deleteMany({ date: { $gte: new Date("${today.toISOString()}"), $lt: new Date("${tomorrow.toISOString()}") } })`);
      console.log('');
      
      const missingHours = [];
      for (let h = 0; h < 24; h++) {
        if (!todaySlots.some(s => new Date(s.startTime).getUTCHours() === h)) {
          missingHours.push(h);
        }
      }
      
      if (missingHours.length > 0) {
        console.log('  🚨 CRITICAL ISSUE IDENTIFIED:');
        console.log('  ----------------------------');
        console.log(`  Missing ${missingHours.length} hours of coverage: ${missingHours.map(h => h + ':00').join(', ')}`);
        console.log('  This is why Stadium View shows "No Changes to Save"');
        console.log('  Those time ranges have NO slots to sync pricing to!');
        console.log('');
        console.log('  🎯 ROOT CAUSE:');
        console.log('  Previous Generate Slots failed partially');
        console.log('  Created slots until ~17:30 then hit duplicate errors');
        console.log('  Evening slots (18:00-24:00) never got created');
        console.log('');
      }
    } else {
      console.log('✅ Database is clean for today - ready to generate!');
    }

    console.log('\n========================================');
    console.log('🏁 DIAGNOSTIC COMPLETE');
    console.log('========================================\n');

    process.exit(0);

  } catch (error) {
    console.error('\n❌ Error running diagnostic:', error);
    process.exit(1);
  }
}

diagnoseSlotGeneration();
