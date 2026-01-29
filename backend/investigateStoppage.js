/**
 * DEEP DIVE: Why did generation stop at hour 17?
 * 
 * Actual DB has:
 * - Hours 0-15: 12 slots each ✅
 * - Hour 16: 10 slots (missing 2) ⚠️
 * - Hour 17: 6 slots (missing 6) ⚠️
 * - Hours 18-23: 0 slots ❌
 * 
 * This suggests generation was running but got interrupted mid-way through hour 16/17
 */

const mongoose = require('mongoose');
require('dotenv').config();

async function investigateStoppage() {
  await mongoose.connect(process.env.MONGODB_URI);
  
  const Slot = require('./models/Slot');
  
  console.log('\n' + '='.repeat(60));
  console.log('🔬 DEEP DIVE: Generation Stoppage Analysis');
  console.log('='.repeat(60));
  
  const today = new Date('2026-01-29');
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  
  const slots = await Slot.find({
    date: { $gte: today, $lt: tomorrow }
  }).sort({ startTime: 1, durationMinutes: 1 }).lean();
  
  console.log('\n📊 DETAILED HOUR 16-17 ANALYSIS:');
  console.log('-'.repeat(60));
  
  // Analyze hour 16 (10 slots - missing 2)
  const hour16 = slots.filter(s => new Date(s.startTime).getUTCHours() === 16);
  console.log('\n⏰ HOUR 16 (Expected: 12, Actual: ' + hour16.length + '):');
  hour16.forEach((s, i) => {
    const time = new Date(s.startTime).toISOString().substr(11, 8);
    const end = new Date(s.endTime).toISOString().substr(11, 8);
    const unit = s.unit.toString().slice(-4);
    console.log(`  ${i+1}. ${time}-${end} [${s.durationMinutes}min] Unit:${unit} ₹${s.price}`);
  });
  
  // Find what's missing in hour 16
  const expectedSlots16 = [];
  const durations = [30, 60, 120];
  const minutes = [0, 30];
  const units = [...new Set(slots.map(s => s.unit.toString()))];
  
  console.log('\n🔍 EXPECTED vs ACTUAL (Hour 16):');
  for (const min of minutes) {
    for (const dur of durations) {
      for (const unit of units) {
        const exists = hour16.find(s => 
          new Date(s.startTime).getUTCMinutes() === min &&
          s.durationMinutes === dur &&
          s.unit.toString() === unit
        );
        const time = `16:${min.toString().padStart(2, '0')}`;
        const status = exists ? '✅' : '❌';
        console.log(`  ${status} ${time} [${dur}min] Unit:${unit.slice(-4)}`);
        if (!exists) {
          expectedSlots16.push({ time, dur, unit: unit.slice(-4) });
        }
      }
    }
  }
  
  // Analyze hour 17 (6 slots - missing 6)
  const hour17 = slots.filter(s => new Date(s.startTime).getUTCHours() === 17);
  console.log('\n⏰ HOUR 17 (Expected: 12, Actual: ' + hour17.length + '):');
  hour17.forEach((s, i) => {
    const time = new Date(s.startTime).toISOString().substr(11, 8);
    const end = new Date(s.endTime).toISOString().substr(11, 8);
    const unit = s.unit.toString().slice(-4);
    console.log(`  ${i+1}. ${time}-${end} [${s.durationMinutes}min] Unit:${unit} ₹${s.price}`);
  });
  
  console.log('\n🔍 EXPECTED vs ACTUAL (Hour 17):');
  const expectedSlots17 = [];
  for (const min of minutes) {
    for (const dur of durations) {
      for (const unit of units) {
        const exists = hour17.find(s => 
          new Date(s.startTime).getUTCMinutes() === min &&
          s.durationMinutes === dur &&
          s.unit.toString() === unit
        );
        const time = `17:${min.toString().padStart(2, '0')}`;
        const status = exists ? '✅' : '❌';
        console.log(`  ${status} ${time} [${dur}min] Unit:${unit.slice(-4)}`);
        if (!exists) {
          expectedSlots17.push({ time, dur, unit: unit.slice(-4) });
        }
      }
    }
  }
  
  // Last successful slot
  const lastSlot = slots[slots.length - 1];
  console.log('\n📍 LAST SUCCESSFULLY CREATED SLOT:');
  console.log('  Time:', new Date(lastSlot.startTime).toISOString());
  console.log('  Duration:', lastSlot.durationMinutes, 'min');
  console.log('  Unit:', lastSlot.unit.toString().slice(-4));
  console.log('  Created at:', lastSlot.createdAt);
  console.log('  Price:', lastSlot.price);
  
  // Check creation pattern
  console.log('\n⏱️ CREATION TIMING PATTERN:');
  const creationTimes = slots.map(s => new Date(s.createdAt).getTime());
  const firstTime = Math.min(...creationTimes);
  const lastTime = Math.max(...creationTimes);
  const duration = lastTime - firstTime;
  
  console.log('  First slot created:', new Date(firstTime).toISOString());
  console.log('  Last slot created:', new Date(lastTime).toISOString());
  console.log('  Total duration:', duration, 'ms (' + (duration / 1000).toFixed(2) + ' seconds)');
  console.log('  Slots created:', slots.length);
  console.log('  Average:', (duration / slots.length).toFixed(2), 'ms/slot');
  
  // CRITICAL: Check if there's a pattern in what stopped
  console.log('\n🎯 STOPPAGE PATTERN:');
  console.log('  Hour 16:00 - 30min slots: ' + (hour16.filter(s => new Date(s.startTime).getUTCMinutes() === 0 && s.durationMinutes === 30).length) + '/2');
  console.log('  Hour 16:00 - 60min slots: ' + (hour16.filter(s => new Date(s.startTime).getUTCMinutes() === 0 && s.durationMinutes === 60).length) + '/2');
  console.log('  Hour 16:00 - 120min slots: ' + (hour16.filter(s => new Date(s.startTime).getUTCMinutes() === 0 && s.durationMinutes === 120).length) + '/2');
  console.log('  Hour 16:30 - 30min slots: ' + (hour16.filter(s => new Date(s.startTime).getUTCMinutes() === 30 && s.durationMinutes === 30).length) + '/2');
  console.log('  Hour 16:30 - 60min slots: ' + (hour16.filter(s => new Date(s.startTime).getUTCMinutes() === 30 && s.durationMinutes === 60).length) + '/2');
  console.log('  Hour 16:30 - 120min slots: ' + (hour16.filter(s => new Date(s.startTime).getUTCMinutes() === 30 && s.durationMinutes === 120).length) + '/2');
  
  console.log('\n  Hour 17:00 - 30min slots: ' + (hour17.filter(s => new Date(s.startTime).getUTCMinutes() === 0 && s.durationMinutes === 30).length) + '/2');
  console.log('  Hour 17:00 - 60min slots: ' + (hour17.filter(s => new Date(s.startTime).getUTCMinutes() === 0 && s.durationMinutes === 60).length) + '/2');
  console.log('  Hour 17:00 - 120min slots: ' + (hour17.filter(s => new Date(s.startTime).getUTCMinutes() === 0 && s.durationMinutes === 120).length) + '/2');
  console.log('  Hour 17:30 - 30min slots: ' + (hour17.filter(s => new Date(s.startTime).getUTCMinutes() === 30 && s.durationMinutes === 30).length) + '/2');
  console.log('  Hour 17:30 - 60min slots: ' + (hour17.filter(s => new Date(s.startTime).getUTCMinutes() === 30 && s.durationMinutes === 60).length) + '/2');
  console.log('  Hour 17:30 - 120min slots: ' + (hour17.filter(s => new Date(s.startTime).getUTCMinutes() === 30 && s.durationMinutes === 120).length) + '/2');
  
  console.log('\n' + '='.repeat(60));
  console.log('💡 CONCLUSION');
  console.log('='.repeat(60));
  console.log('\nGeneration was running normally but stopped abruptly.');
  console.log('Missing slots in hour 16 and 17 suggest it stopped mid-execution.');
  console.log('\nMost likely causes:');
  console.log('  1. Database insert error/exception');
  console.log('  2. Timeout or memory limit reached');
  console.log('  3. Hard cap limit hit (check SLOT_GENERATION_HARD_CAP)');
  console.log('  4. Batch insert failure for specific slots');
  console.log('\nThe generation code itself is correct (loops 0-23).');
  console.log('Something external stopped it during execution.\n');
  
  await mongoose.disconnect();
}

investigateStoppage().catch(console.error);
