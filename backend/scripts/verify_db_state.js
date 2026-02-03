/**
 * VERIFY DATABASE STATE
 * Check what slots actually exist and their status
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

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('✅ Connected to MongoDB\n');

  const owner = await Owner.findOne({ ownerId: 'owner-1769513056938-kfgimqe1h' });
  if (!owner) {
    console.error('❌ Owner not found');
    process.exit(1);
  }

  const targetDate = '2026-02-03';
  const fromDate = new Date(targetDate + 'T00:00:00.000Z');
  const toDate = new Date(targetDate + 'T00:00:00.000Z');
  toDate.setDate(toDate.getDate() + 1);

  console.log('═══════════════════════════════════════════════════════');
  console.log('🔍 DATABASE STATE VERIFICATION');
  console.log('═══════════════════════════════════════════════════════');
  console.log(`📅 Date: ${targetDate}`);
  console.log(`👤 Owner: ${owner.username}\n`);

  // Query using startTime (like listOwnerSlots does)
  const slots = await Slot.find({
    owner: owner._id,
    startTime: { $gte: fromDate, $lt: toDate }
  }).sort({ startTime: 1 });

  console.log(`✅ Found ${slots.length} slots for ${targetDate}\n`);

  if (slots.length === 0) {
    console.log('⚠️  No slots found! Database is empty or query is wrong.\n');
    await mongoose.connection.close();
    return;
  }

  // Group by status and IST hour
  const byStatus = { available: 0, closed: 0, reserved: 0, booked: 0 };
  const closedSlots = [];

  slots.forEach(slot => {
    byStatus[slot.status]++;
    if (slot.status === 'closed') {
      const istTime = toIST(slot.startTime);
      const istHour = parseInt(istTime.split(':')[0]);
      closedSlots.push({ istTime, istHour, utcTime: slot.startTime.toISOString() });
    }
  });

  console.log('Status breakdown:');
  console.log(`  Available: ${byStatus.available}`);
  console.log(`  Closed: ${byStatus.closed}`);
  console.log(`  Reserved: ${byStatus.reserved}`);
  console.log(`  Booked: ${byStatus.booked}\n`);

  if (byStatus.closed > 0) {
    console.log(`📋 Closed slots (${byStatus.closed} total):\n`);
    
    // Group by IST hour
    const byHour = {};
    closedSlots.forEach(s => {
      if (!byHour[s.istHour]) byHour[s.istHour] = [];
      byHour[s.istHour].push(s);
    });

    Object.keys(byHour).sort((a, b) => parseInt(a) - parseInt(b)).forEach(hour => {
      console.log(`  IST ${hour}:00 - ${hour}:59: ${byHour[hour].length} slots closed`);
    });

    console.log('\n📊 Expected behavior:');
    console.log('  ✅ Closed: IST 06:00 - 11:59 (Morning)');
    console.log('  ❌ NOT closed: IST 00:00 - 05:59 (Offpeak)');
    console.log('  ❌ NOT closed: IST 12:00 - 17:59 (Afternoon)');
    console.log('  ❌ NOT closed: IST 18:00 - 23:59 (Evening)\n');

    const offpeakClosed = closedSlots.filter(s => s.istHour >= 0 && s.istHour < 6).length;
    const morningClosed = closedSlots.filter(s => s.istHour >= 6 && s.istHour < 12).length;
    const afternoonClosed = closedSlots.filter(s => s.istHour >= 12 && s.istHour < 18).length;
    const eveningClosed = closedSlots.filter(s => s.istHour >= 18 && s.istHour < 24).length;

    console.log('═══════════════════════════════════════════════════════');
    console.log('VERIFICATION RESULTS:');
    console.log('═══════════════════════════════════════════════════════\n');

    if (offpeakClosed === 0) {
      console.log('✅ TEST 1 PASSED: No Offpeak slots closed (IST 00:00-05:59)');
    } else {
      console.log(`❌ TEST 1 FAILED: ${offpeakClosed} Offpeak slots wrongly closed!`);
    }

    if (morningClosed > 0) {
      console.log(`✅ TEST 2 PASSED: ${morningClosed} Morning slots closed (IST 06:00-11:59)`);
    } else {
      console.log('❌ TEST 2 FAILED: No Morning slots closed!');
    }

    if (afternoonClosed === 0) {
      console.log('✅ TEST 3 PASSED: No Afternoon slots closed (IST 12:00-17:59)');
    } else {
      console.log(`❌ TEST 3 FAILED: ${afternoonClosed} Afternoon slots wrongly closed!`);
    }

    if (eveningClosed === 0) {
      console.log('✅ TEST 4 PASSED: No Evening slots closed (IST 18:00-23:59)');
    } else {
      console.log(`❌ TEST 4 FAILED: ${eveningClosed} Evening slots wrongly closed!`);
    }

  } else {
    console.log('⚠️  No closed slots found. Did the Morning category closure execute?\n');
  }

  console.log('\n═══════════════════════════════════════════════════════\n');

  await mongoose.connection.close();
}

main().catch(err => {
  console.error('❌ Error:', err);
  process.exit(1);
});
