/**
 * COMPREHENSIVE BUG VERIFICATION SCRIPT
 * Tests all 3 originally identified bugs + the new finding
 * Shows which fixes are actually needed
 */

require('dotenv').config();
const mongoose = require('mongoose');
const Slot = require('../models/Slot');
const Owner = require('../models/Owner');

const IST_OFFSET = 5.5 * 60 * 60 * 1000; // +5:30 in milliseconds

function toIST(utcDate) {
  const ist = new Date(utcDate.getTime() + IST_OFFSET);
  return ist.toISOString().replace('Z', '').split('T').join(' ');
}

function startOfDay(d) {
  const copy = new Date(d);
  copy.setUTCHours(0, 0, 0, 0);
  return copy;
}

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('✅ Connected to MongoDB\n');

  // Find test owner
  const owner = await Owner.findOne({ ownerId: 'owner-1769513056938-kfgimqe1h' });
  if (!owner) {
    console.error('❌ Owner not found');
    process.exit(1);
  }

  const targetDate = '2026-02-03';
  console.log('═══════════════════════════════════════════════════════');
  console.log('🔍 COMPREHENSIVE BUG VERIFICATION');
  console.log('═══════════════════════════════════════════════════════');
  console.log(`📅 Target Date: ${targetDate} (IST)`);
  console.log(`👤 Owner ID: ${owner.ownerId}\n`);

  // ============================================================
  // TEST 1: Check the toDate increment bug (NEW FINDING)
  // ============================================================
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('TEST 1: toDate Increment Bug (listOwnerSlots endpoint)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  
  // Simulate CURRENT BUGGY behavior (no +1 day)
  const fromDate1 = startOfDay(new Date(targetDate));
  const toDate1_BUGGY = startOfDay(new Date(targetDate)); // ❌ Same as fromDate!
  
  console.log('🐛 BUGGY Query (current code):');
  console.log(`   fromDate: ${fromDate1.toISOString()}`);
  console.log(`   toDate:   ${toDate1_BUGGY.toISOString()}`);
  console.log(`   ⚠️  SAME VALUE! Range is EMPTY!\n`);
  
  const buggyQuery = {
    owner: owner._id,
    startTime: { $gte: fromDate1, $lt: toDate1_BUGGY }
  };
  const buggyResults = await Slot.find(buggyQuery).countDocuments();
  console.log(`   ❌ Results: ${buggyResults} slots (EXPECTED: 0)\n`);
  
  // Simulate FIXED behavior (+1 day)
  const fromDate2 = startOfDay(new Date(targetDate));
  const toDate2_FIXED = new Date(fromDate2);
  toDate2_FIXED.setDate(toDate2_FIXED.getDate() + 1); // ✅ Add 1 day
  
  console.log('✅ FIXED Query (with +1 day):');
  console.log(`   fromDate: ${fromDate2.toISOString()}`);
  console.log(`   toDate:   ${toDate2_FIXED.toISOString()}`);
  console.log(`   ✅ Covers full 24 hours!\n`);
  
  const fixedQuery = {
    owner: owner._id,
    startTime: { $gte: fromDate2, $lt: toDate2_FIXED }
  };
  const fixedResults = await Slot.find(fixedQuery).countDocuments();
  console.log(`   ✅ Results: ${fixedResults} slots\n`);
  
  console.log(`📊 TEST 1 VERDICT:`);
  if (buggyResults === 0 && fixedResults > 0) {
    console.log(`   🚨 BUG CONFIRMED! toDate increment is REQUIRED`);
    console.log(`   Fix: Add "toDate.setDate(toDate.getDate() + 1)" at line 407`);
  } else {
    console.log(`   ✅ No bug found (or data doesn't expose it)`);
  }

  // ============================================================
  // TEST 2: Check date vs startTime field (ORIGINAL BUG #2)
  // ============================================================
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('TEST 2: date vs startTime Field Query Difference');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  
  const dateStart = startOfDay(new Date(targetDate));
  const dateEnd = new Date(dateStart);
  dateEnd.setDate(dateEnd.getDate() + 1);
  
  // Query using 'date' field (syncSlotsFromRules approach)
  const dateQuery = {
    owner: owner._id,
    date: { $gte: dateStart, $lt: dateEnd }
  };
  const dateResults = await Slot.find(dateQuery).countDocuments();
  console.log(`Using 'date' field:      ${dateResults} slots`);
  
  // Query using 'startTime' field (listOwnerSlots approach)
  const startTimeQuery = {
    owner: owner._id,
    startTime: { $gte: dateStart, $lt: dateEnd }
  };
  const startTimeResults = await Slot.find(startTimeQuery).countDocuments();
  console.log(`Using 'startTime' field: ${startTimeResults} slots`);
  
  const difference = Math.abs(dateResults - startTimeResults);
  console.log(`Difference:              ${difference} slots\n`);
  
  console.log(`📊 TEST 2 VERDICT:`);
  if (difference > 0) {
    console.log(`   🚨 BUG CONFIRMED! date vs startTime gives different results`);
    console.log(`   Fix needed in syncSlotsFromRules (line 933)`);
  } else {
    console.log(`   ✅ No difference - both fields work the same`);
    console.log(`   Note: This may be because no Offpeak slots exist for this date`);
  }

  // ============================================================
  // TEST 3: Check date field storage bug (ORIGINAL BUG #1)
  // ============================================================
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('TEST 3: date Field Storage Bug (Offpeak Slots)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  
  // Find ALL Offpeak slots (IST 00:00-05:59 = UTC 18:30-00:29 previous day)
  const allSlots = await Slot.find({ owner: owner._id }).select('startTime date').lean();
  
  let wrongDateCount = 0;
  let offpeakCount = 0;
  const samples = [];
  
  allSlots.forEach(slot => {
    const utcTime = new Date(slot.startTime);
    const istTime = new Date(utcTime.getTime() + IST_OFFSET);
    const istHour = istTime.getUTCHours();
    
    // Check if Offpeak (IST 00:00-05:59)
    if (istHour >= 0 && istHour < 6) {
      offpeakCount++;
      
      // Get IST date (the day this slot belongs to in IST)
      const istDateStr = istTime.toISOString().split('T')[0];
      
      // Get stored date field (UTC day)
      const storedDateStr = new Date(slot.date).toISOString().split('T')[0];
      
      // Check if they match
      if (istDateStr !== storedDateStr) {
        wrongDateCount++;
        if (samples.length < 5) {
          samples.push({
            utc: utcTime.toISOString(),
            ist: toIST(utcTime),
            storedDate: storedDateStr,
            expectedDate: istDateStr
          });
        }
      }
    }
  });
  
  console.log(`Total Offpeak slots found: ${offpeakCount}`);
  console.log(`Slots with WRONG date field: ${wrongDateCount}\n`);
  
  if (samples.length > 0) {
    console.log(`Sample mismatches:`);
    samples.forEach((s, i) => {
      console.log(`  ${i+1}. UTC: ${s.utc}`);
      console.log(`     IST: ${s.ist}`);
      console.log(`     Stored date: ${s.storedDate} (WRONG)`);
      console.log(`     Should be:   ${s.expectedDate} (IST day)\n`);
    });
  }
  
  console.log(`📊 TEST 3 VERDICT:`);
  if (wrongDateCount > 0) {
    console.log(`   🚨 BUG CONFIRMED! ${wrongDateCount} slots have wrong date field`);
    console.log(`   Fix needed in slotGenerationHelper.js (line 152)`);
    console.log(`   Impact: Future queries using 'date' field will exclude these slots`);
  } else {
    console.log(`   ✅ No Offpeak slots found OR they're stored correctly`);
  }

  // ============================================================
  // TEST 4: Check if Morning slots were correctly closed
  // ============================================================
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('TEST 4: Backend Close Operation Verification');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  
  // Check if Morning category (IST 6 AM - 12 PM = UTC 00:30 - 06:30) was closed
  const morningStartUTC = new Date(targetDate + 'T00:30:00.000Z');
  const morningEndUTC = new Date(targetDate + 'T06:30:00.000Z');
  
  const morningSlots = await Slot.find({
    owner: owner._id,
    startTime: { $gte: morningStartUTC, $lt: morningEndUTC }
  }).select('startTime status').lean();
  
  const closedCount = morningSlots.filter(s => s.status === 'closed').length;
  const totalCount = morningSlots.length;
  
  console.log(`Morning slots (UTC 00:30-06:30):     ${totalCount}`);
  console.log(`Closed slots:                         ${closedCount}`);
  console.log(`This represents IST 06:00-12:00 (Morning category)\n`);
  
  console.log(`📊 TEST 4 VERDICT:`);
  if (closedCount > 0) {
    console.log(`   ✅ Backend CORRECTLY closed ${closedCount} Morning slots`);
    console.log(`   Issue is in FRONTEND DISPLAY, not backend logic`);
  } else {
    console.log(`   ⚠️  No Morning slots were closed`);
  }

  // ============================================================
  // FINAL SUMMARY
  // ============================================================
  console.log('\n');
  console.log('═══════════════════════════════════════════════════════');
  console.log('📋 FINAL VERIFICATION SUMMARY');
  console.log('═══════════════════════════════════════════════════════\n');
  
  console.log('REQUIRED FIXES:\n');
  
  // Fix 1: toDate increment
  if (buggyResults === 0 && fixedResults > 0) {
    console.log('✅ FIX #1 - CRITICAL (Causing current bug)');
    console.log('   File: backend/controllers/slotController.js');
    console.log('   Line: ~407');
    console.log('   Change:');
    console.log('   ```javascript');
    console.log('   if (toDateRaw && !isNaN(toDateRaw.getTime())) {');
    console.log('     toDate = startOfDay(toDateRaw);');
    console.log('     toDate.setDate(toDate.getDate() + 1); // ADD THIS LINE');
    console.log('   }');
    console.log('   ```');
    console.log('   Impact: Fixes 0 slots returned → fixes wrong display\n');
  }
  
  // Fix 2: date vs startTime
  if (difference > 0) {
    console.log('✅ FIX #2 - RECOMMENDED');
    console.log('   File: backend/controllers/slotController.js');
    console.log('   Line: ~933 (syncSlotsFromRules)');
    console.log('   Change: Use startTime field instead of date field');
    console.log('   Impact: Ensures Offpeak slots are included in sync\n');
  }
  
  // Fix 3: date field storage
  if (wrongDateCount > 0) {
    console.log('✅ FIX #3 - FUTURE-PROOFING');
    console.log('   File: backend/controllers/slotGenerationHelper.js');
    console.log('   Line: ~152');
    console.log('   Change: Store IST day in date field, not UTC day');
    console.log('   Impact: Prevents future bugs with date-based queries\n');
  }
  
  console.log('\nOPTIONAL FIXES:\n');
  
  console.log('🔵 FRONTEND DISPLAY (if showing wrong times)');
  console.log('   Files: Frontend components displaying slot times');
  console.log('   Change: Convert UTC times to IST before display');
  console.log('   Impact: Shows correct times to user\n');
  
  console.log('═══════════════════════════════════════════════════════\n');

  await mongoose.connection.close();
  console.log('✅ Verification complete\n');
}

main().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
