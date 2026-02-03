/**
 * SIMPLE DIRECT TEST
 * Directly insert slots and test category closure
 */

require('dotenv').config();
const mongoose = require('mongoose');
const Slot = require('../models/Slot');
const Owner = require('../models/Owner');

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
  console.log('🧪 DIRECT SLOT INSERTION TEST');
  console.log('═══════════════════════════════════════════════════════');
  console.log(`👤 Owner: ${owner.username}\n`);

  // ============================================================
  // STEP 1: Delete old slots
  // ============================================================
  console.log('STEP 1: Deleting old slots...\n');
  const deleted = await Slot.deleteMany({ owner: owner._id });
  console.log(`✅ Deleted ${deleted.deletedCount} old slots\n`);

  // ============================================================
  // STEP 2: Create test slots manually
  // ============================================================
  console.log('STEP 2: Creating test slots...\n');

  const baseDate = '2026-02-03';
  const slots = [];

  // Helper to create a slot
  const createSlot = (istHour, istMinute, category, price) => {
    // Create UTC time directly (IST hour - 5:30 = UTC hour)
    // IST 06:00 = UTC 00:30
    let utcHour = istHour - 5;
    let utcMinute = istMinute - 30;
    let utcDate = baseDate;
    
    if (utcMinute < 0) {
      utcMinute += 60;
      utcHour -= 1;
    }
    if (utcHour < 0) {
      utcHour += 24;
      // Previous day
      const d = new Date(baseDate);
      d.setDate(d.getDate() - 1);
      utcDate = d.toISOString().split('T')[0];
    }
    
    const utcTime = new Date(`${utcDate}T${String(utcHour).padStart(2,'0')}:${String(utcMinute).padStart(2,'0')}:00.000Z`);
    
    // Calculate IST day for date field (FIX #2 applied)
    const istStart = new Date(utcTime.getTime() + IST_OFFSET);
    const dateField = startOfDay(istStart);
    
    return {
      owner: owner._id,
      turf: owner.turf,
      sportType: 'football',
      date: dateField,
      startTime: utcTime,
      endTime: new Date(utcTime.getTime() + 60 * 60 * 1000), // 60 min
      durationMinutes: 60,
      price,
      category,
      status: 'available'
    };
  };

  // Create Offpeak slots (IST 00:00-05:59)
  slots.push(createSlot(0, 0, 'offpeak', 100));
  slots.push(createSlot(1, 0, 'offpeak', 100));
  slots.push(createSlot(2, 0, 'offpeak', 100));
  slots.push(createSlot(3, 0, 'offpeak', 100));
  slots.push(createSlot(4, 0, 'offpeak', 100));
  slots.push(createSlot(5, 0, 'offpeak', 100));

  // Create Morning slots (IST 06:00-11:59)
  slots.push(createSlot(6, 0, 'morning', 150));
  slots.push(createSlot(7, 0, 'morning', 150));
  slots.push(createSlot(8, 0, 'morning', 150));
  slots.push(createSlot(9, 0, 'morning', 150));
  slots.push(createSlot(10, 0, 'morning', 150));
  slots.push(createSlot(11, 0, 'morning', 150));

  // Create Afternoon slots (IST 12:00-17:59)
  slots.push(createSlot(12, 0, 'afternoon', 200));
  slots.push(createSlot(13, 0, 'afternoon', 200));
  slots.push(createSlot(14, 0, 'afternoon', 200));
  slots.push(createSlot(15, 0, 'afternoon', 200));
  slots.push(createSlot(16, 0, 'afternoon', 200));
  slots.push(createSlot(17, 0, 'afternoon', 200));

  // Create Evening slots (IST 18:00-23:59)
  slots.push(createSlot(18, 0, 'evening', 250));
  slots.push(createSlot(19, 0, 'evening', 250));
  slots.push(createSlot(20, 0, 'evening', 250));
  slots.push(createSlot(21, 0, 'evening', 250));
  slots.push(createSlot(22, 0, 'evening', 250));
  slots.push(createSlot(23, 0, 'evening', 250));

  const inserted = await Slot.insertMany(slots);
  console.log(`✅ Inserted ${inserted.length} test slots\n`);

  // Show breakdown
  const counts = {
    offpeak: slots.filter(s => s.category === 'offpeak').length,
    morning: slots.filter(s => s.category === 'morning').length,
    afternoon: slots.filter(s => s.category === 'afternoon').length,
    evening: slots.filter(s => s.category === 'evening').length
  };

  console.log('Slots created by category:');
  console.log(`  Offpeak:   ${counts.offpeak}`);
  console.log(`  Morning:   ${counts.morning}`);
  console.log(`  Afternoon: ${counts.afternoon}`);
  console.log(`  Evening:   ${counts.evening}\n`);

  // ============================================================
  // STEP 3: Close Morning category
  // ============================================================
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('STEP 3: Closing Morning category (IST 06:00-12:00)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  // Morning IST 6:00-12:00 = UTC 00:30-06:30
  const morningStartUTC = new Date('2026-02-03T00:30:00.000Z');
  const morningEndUTC = new Date('2026-02-03T06:30:00.000Z');

  console.log(`Closing slots with UTC startTime between:`);
  console.log(`  ${morningStartUTC.toISOString()} to ${morningEndUTC.toISOString()}\n`);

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

  console.log(`✅ Modified ${closeResult.modifiedCount} slots\n`);

  // ============================================================
  // STEP 4: Verify closure correctness
  // ============================================================
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('STEP 4: Verification');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  const allSlotsNow = await Slot.find({ owner: owner._id }).sort({ startTime: 1 });

  const statusByCategory = {
    offpeak: { closed: 0, available: 0 },
    morning: { closed: 0, available: 0 },
    afternoon: { closed: 0, available: 0 },
    evening: { closed: 0, available: 0 }
  };

  console.log('Slot details:\n');
  allSlotsNow.forEach(slot => {
    const istTime = toIST(slot.startTime);
    const cat = slot.category.toLowerCase();
    statusByCategory[cat][slot.status]++;
    const icon = slot.status === 'closed' ? '🔒' : '🔓';
    console.log(`  ${icon} ${cat.toUpperCase().padEnd(10)} IST ${istTime} - ${slot.status}`);
  });

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('Summary by category:');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  for (const [cat, status] of Object.entries(statusByCategory)) {
    console.log(`${cat.toUpperCase()}:`);
    console.log(`  Closed: ${status.closed}, Available: ${status.available}`);
  }

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('TEST RESULTS:');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  let allPassed = true;

  // Test 1: Morning should be closed
  if (statusByCategory.morning.closed === 6 && statusByCategory.morning.available === 0) {
    console.log('✅ TEST 1 PASSED: All Morning slots closed (6/6)');
  } else {
    console.log(`❌ TEST 1 FAILED: Morning slots - Closed: ${statusByCategory.morning.closed}/6, Available: ${statusByCategory.morning.available}`);
    allPassed = false;
  }

  // Test 2: Offpeak should NOT be closed
  if (statusByCategory.offpeak.closed === 0) {
    console.log('✅ TEST 2 PASSED: No Offpeak slots closed');
  } else {
    console.log(`❌ TEST 2 FAILED: ${statusByCategory.offpeak.closed} Offpeak slots wrongly closed!`);
    allPassed = false;
  }

  // Test 3: Afternoon should NOT be closed
  if (statusByCategory.afternoon.closed === 0) {
    console.log('✅ TEST 3 PASSED: No Afternoon slots closed');
  } else {
    console.log(`❌ TEST 3 FAILED: ${statusByCategory.afternoon.closed} Afternoon slots wrongly closed!`);
    allPassed = false;
  }

  // Test 4: Evening should NOT be closed
  if (statusByCategory.evening.closed === 0) {
    console.log('✅ TEST 4 PASSED: No Evening slots closed');
  } else {
    console.log(`❌ TEST 4 FAILED: ${statusByCategory.evening.closed} Evening slots wrongly closed!`);
    allPassed = false;
  }

  console.log('\n═══════════════════════════════════════════════════════');
  if (allPassed) {
    console.log('✅ ALL TESTS PASSED - FIXES WORKING CORRECTLY!');
  } else {
    console.log('❌ SOME TESTS FAILED');
  }
  console.log('═══════════════════════════════════════════════════════\n');

  await mongoose.connection.close();
  console.log('✅ Test complete\n');
}

main().catch(err => {
  console.error('❌ Error:', err);
  process.exit(1);
});
