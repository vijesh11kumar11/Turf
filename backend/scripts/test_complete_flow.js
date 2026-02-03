/**
 * COMPLETE FLOW TEST
 * 1. Delete old data
 * 2. Generate new slots with fixes
 * 3. Close a category
 * 4. Verify only correct slots are closed
 */

require('dotenv').config();
const mongoose = require('mongoose');
const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');
const Owner = require('../models/Owner');
const { performSlotGeneration } = require('../controllers/slotGenerationHelper');

const IST_OFFSET = 5.5 * 60 * 60 * 1000;

function toIST(utcDate) {
  const ist = new Date(utcDate.getTime() + IST_OFFSET);
  const hours = String(ist.getUTCHours()).padStart(2, '0');
  const mins = String(ist.getUTCMinutes()).padStart(2, '0');
  return `${hours}:${mins}`;
}

function startOfDay(d) {
  const copy = new Date(d);
  copy.setUTCHours(0, 0, 0, 0);
  return copy;
}

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('✅ Connected to MongoDB\n');

  const owner = await Owner.findOne({ ownerId: 'owner-1769513056938-kfgimqe1h' });
  if (!owner) {
    console.error('❌ Owner not found');
    process.exit(1);
  }

  console.log('═══════════════════════════════════════════════════════');
  console.log('🧪 COMPLETE FLOW TEST WITH FIXES');
  console.log('═══════════════════════════════════════════════════════');
  console.log(`👤 Owner: ${owner.username} (${owner.ownerId})\n`);

  // ============================================================
  // STEP 1: Delete old data
  // ============================================================
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('STEP 1: Deleting old data');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  const deletedSlots = await Slot.deleteMany({ owner: owner._id });
  const deletedRules = await SlotRule.deleteMany({ owner: owner._id });
  
  console.log(`✅ Deleted ${deletedSlots.deletedCount} old slots`);
  console.log(`✅ Deleted ${deletedRules.deletedCount} old rules\n`);

  // ============================================================
  // STEP 2: Generate new slots with fixed code
  // ============================================================
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('STEP 2: Generating new slots (with fixes applied)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  const from = startOfDay(new Date('2026-02-03'));
  const to = new Date(from);
  to.setDate(to.getDate() + 1); // Generate for 1 day

  // Simple pricing: duration-based pricing for all hours
  const singleDayPricing = {
    '60': 150,  // ₹150 for 60-minute slots
    '90': 200   // ₹200 for 90-minute slots
  };

  console.log(`📅 Generating slots from ${from.toISOString().split('T')[0]} to ${to.toISOString().split('T')[0]}`);
  console.log(`💰 Pricing: 60min=₹150, 90min=₹200\n`);

  const stats = await performSlotGeneration({
    owner,
    targetUnits: [],
    unitDetails: null,
    from,
    to,
    durations: [60, 90],
    singleDayPricing,
    patternPricing: null,
    eveningHour: 18,
    closeHours: [],
    normManage: []
  });

  console.log(`✅ Generated slots:`);
  console.log(`   Constructed: ${stats.constructed}`);
  console.log(`   Inserted: ${stats.insertedCount}`);
  console.log(`   Duplicates: ${stats.dupCount}`);
  console.log(`   Errors: ${stats.otherErrors}\n`);

  if (stats.insertedCount === 0) {
    console.error('❌ No slots were generated! Exiting...');
    process.exit(1);
  }

  // ============================================================
  // STEP 3: Verify generated slots
  // ============================================================
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('STEP 3: Verifying generated slots');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  const allSlots = await Slot.find({ owner: owner._id }).sort({ startTime: 1 });
  
  console.log(`Total slots in database: ${allSlots.length}\n`);

  // Group by category
  const byCategory = {
    offpeak: [],
    morning: [],
    afternoon: [],
    evening: []
  };

  allSlots.forEach(slot => {
    const cat = slot.category?.toLowerCase();
    if (byCategory[cat]) {
      byCategory[cat].push(slot);
    }
  });

  console.log('Slots by category:');
  console.log(`  Offpeak (IST 00:00-05:59):   ${byCategory.offpeak.length} slots`);
  console.log(`  Morning (IST 06:00-11:59):   ${byCategory.morning.length} slots`);
  console.log(`  Afternoon (IST 12:00-17:59): ${byCategory.afternoon.length} slots`);
  console.log(`  Evening (IST 18:00-23:59):   ${byCategory.evening.length} slots\n`);

  // Show sample slots from each category
  console.log('Sample slots (first from each category):');
  for (const [cat, slots] of Object.entries(byCategory)) {
    if (slots.length > 0) {
      const slot = slots[0];
      const istTime = toIST(slot.startTime);
      console.log(`  ${cat.toUpperCase()}: IST ${istTime}, Price ₹${slot.price}, Status: ${slot.status}`);
    }
  }
  console.log();

  // ============================================================
  // STEP 4: Close Morning category
  // ============================================================
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('STEP 4: Closing Morning category (IST 06:00-12:00)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  // Morning in IST = 6 AM to 12 PM IST
  // In UTC = 00:30 to 06:30 UTC (since IST = UTC+5:30)
  const morningStartUTC = new Date('2026-02-03T00:30:00.000Z');
  const morningEndUTC = new Date('2026-02-03T06:30:00.000Z');

  console.log(`Closing slots between:`);
  console.log(`  UTC: ${morningStartUTC.toISOString()} to ${morningEndUTC.toISOString()}`);
  console.log(`  IST: 06:00 to 12:00\n`);

  const closeResult = await Slot.updateMany(
    {
      owner: owner._id,
      startTime: { $gte: morningStartUTC, $lt: morningEndUTC },
      status: 'available'
    },
    {
      $set: { status: 'closed' }
    }
  );

  console.log(`✅ Closed ${closeResult.modifiedCount} Morning slots\n`);

  // ============================================================
  // STEP 5: Verify correct slots were closed
  // ============================================================
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('STEP 5: Verifying closure affected correct slots');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  // Check each category
  const statusByCategory = {};
  
  for (const cat of ['offpeak', 'morning', 'afternoon', 'evening']) {
    const categorySlots = await Slot.find({ 
      owner: owner._id, 
      category: cat 
    });
    
    const closed = categorySlots.filter(s => s.status === 'closed').length;
    const available = categorySlots.filter(s => s.status === 'available').length;
    
    statusByCategory[cat] = { closed, available, total: categorySlots.length };
  }

  console.log('Status by category:');
  for (const [cat, counts] of Object.entries(statusByCategory)) {
    const icon = counts.closed > 0 ? '🔒' : '🔓';
    console.log(`  ${icon} ${cat.toUpperCase()}:`);
    console.log(`     Total: ${counts.total}, Closed: ${counts.closed}, Available: ${counts.available}`);
  }
  console.log();

  // Verify expectations
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('VERIFICATION RESULTS:');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  let allPassed = true;

  // Test 1: Morning should have closed slots
  if (statusByCategory.morning.closed > 0) {
    console.log('✅ TEST 1 PASSED: Morning category has closed slots');
  } else {
    console.log('❌ TEST 1 FAILED: Morning category has NO closed slots');
    allPassed = false;
  }

  // Test 2: Offpeak should NOT have closed slots
  if (statusByCategory.offpeak.closed === 0) {
    console.log('✅ TEST 2 PASSED: Offpeak category has NO closed slots (correct)');
  } else {
    console.log(`❌ TEST 2 FAILED: Offpeak category has ${statusByCategory.offpeak.closed} closed slots (WRONG!)`);
    allPassed = false;
  }

  // Test 3: Afternoon should NOT have closed slots
  if (statusByCategory.afternoon.closed === 0) {
    console.log('✅ TEST 3 PASSED: Afternoon category has NO closed slots (correct)');
  } else {
    console.log(`❌ TEST 3 FAILED: Afternoon category has ${statusByCategory.afternoon.closed} closed slots (WRONG!)`);
    allPassed = false;
  }

  // Test 4: Evening should NOT have closed slots
  if (statusByCategory.evening.closed === 0) {
    console.log('✅ TEST 4 PASSED: Evening category has NO closed slots (correct)');
  } else {
    console.log(`❌ TEST 4 FAILED: Evening category has ${statusByCategory.evening.closed} closed slots (WRONG!)`);
    allPassed = false;
  }

  console.log();

  // ============================================================
  // STEP 6: Verify date field is correct for Offpeak slots
  // ============================================================
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('STEP 6: Verifying date field fix (Offpeak slots)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  if (byCategory.offpeak.length > 0) {
    let correctDateCount = 0;
    let wrongDateCount = 0;

    byCategory.offpeak.forEach(slot => {
      const utcTime = new Date(slot.startTime);
      const istTime = new Date(utcTime.getTime() + IST_OFFSET);
      const istDateStr = istTime.toISOString().split('T')[0];
      const storedDateStr = new Date(slot.date).toISOString().split('T')[0];

      if (istDateStr === storedDateStr) {
        correctDateCount++;
      } else {
        wrongDateCount++;
      }
    });

    console.log(`Offpeak slots checked: ${byCategory.offpeak.length}`);
    console.log(`  Correct date field: ${correctDateCount}`);
    console.log(`  Wrong date field: ${wrongDateCount}\n`);

    if (wrongDateCount === 0) {
      console.log('✅ TEST 5 PASSED: All Offpeak slots have correct IST date field');
    } else {
      console.log(`❌ TEST 5 FAILED: ${wrongDateCount} Offpeak slots have wrong date field`);
      allPassed = false;
    }
  } else {
    console.log('⚠️  No Offpeak slots generated (might be expected for this date)');
  }

  console.log();

  // ============================================================
  // FINAL RESULT
  // ============================================================
  console.log('═══════════════════════════════════════════════════════');
  if (allPassed) {
    console.log('✅ ALL TESTS PASSED - FIXES ARE WORKING CORRECTLY!');
  } else {
    console.log('❌ SOME TESTS FAILED - REVIEW RESULTS ABOVE');
  }
  console.log('═══════════════════════════════════════════════════════\n');

  await mongoose.connection.close();
  console.log('✅ Test complete\n');
}

main().catch(err => {
  console.error('❌ Error:', err);
  process.exit(1);
});
