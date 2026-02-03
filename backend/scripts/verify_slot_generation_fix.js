// Verification script for IST timezone fix in slot generation
const mongoose = require('mongoose');
const Slot = require('../models/Slot');

async function verifyFix() {
  await mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');
  console.log('\n🔍 SLOT GENERATION TIMEZONE FIX VERIFICATION\n');
  console.log('='.repeat(70));
  
  // After you regenerate slots in the UI, run this to verify they're at correct times
  
  const date = new Date('2026-02-03T00:00:00.000Z');
  const dateEnd = new Date('2026-02-04T00:00:00.000Z');
  
  const slots = await Slot.find({
    date: { $gte: date, $lt: dateEnd }
  }).sort({ startTime: 1 }).limit(50);
  
  console.log(`\n📊 Found ${slots.length} slots (showing first 50)\n`);
  console.log('Expected behavior:');
  console.log('  - Slots with IST label "6:00 AM" should have startTime = UTC 00:30');
  console.log('  - Slots with IST label "12:00 PM" should have startTime = UTC 06:30');
  console.log('  - Slots with IST label "12:30 AM" should have startTime = UTC 19:00 (prev day)\n');
  
  console.log('UTC Time  → IST Time    | Duration | Status    | Price');
  console.log('-'.repeat(70));
  
  slots.forEach(slot => {
    const utcHour = slot.startTime.getUTCHours();
    const utcMin = slot.startTime.getUTCMinutes();
    
    // Convert UTC to IST for display
    const utcMinutes = utcHour * 60 + utcMin;
    const istMinutes = (utcMinutes + 330) % 1440;
    const istHour = Math.floor(istMinutes / 60);
    const istMin = istMinutes % 60;
    
    const utcTime = `${utcHour.toString().padStart(2, '0')}:${utcMin.toString().padStart(2, '0')}`;
    const istTime = `${istHour.toString().padStart(2, '0')}:${istMin.toString().padStart(2, '0')}`;
    
    const marker = (istHour >= 6 && istHour < 12) ? '🌅 Morning' : 
                   (istHour >= 1 && istHour < 6) ? '🌙 Offpeak' :
                   (istHour >= 12 && istHour < 18) ? '☀️  Afternoon' : '🌆 Evening';
    
    console.log(`${utcTime}      → ${istTime}     | ${slot.duration}min     | ${slot.status.padEnd(9)} | ₹${slot.price} ${marker}`);
  });
  
  console.log('\n' + '='.repeat(70));
  
  // Check specific Morning category slots
  console.log('\n🔍 MORNING CATEGORY VERIFICATION (IST 6:00-12:00 = UTC 00:30-06:30):');
  console.log('-'.repeat(70));
  
  const morningStart = new Date('2026-02-03T00:30:00.000Z'); // IST 6:00 AM
  const morningEnd = new Date('2026-02-03T06:30:00.000Z');   // IST 12:00 PM
  
  const morningSlots = await Slot.find({
    date: { $gte: date, $lt: dateEnd },
    startTime: { $gte: morningStart, $lt: morningEnd }
  }).countDocuments();
  
  console.log(`Total slots in Morning range (UTC 00:30-06:30): ${morningSlots}`);
  console.log('Expected: ~38 slots per unit (12 half-hours × 3 durations + overlap)');
  
  // Check Offpeak category slots  
  console.log('\n🔍 OFFPEAK CATEGORY VERIFICATION (IST 1:00-5:30 = UTC 19:30 prev-00:00):');
  console.log('-'.repeat(70));
  
  const offpeakStart = new Date('2026-02-02T19:30:00.000Z'); // IST 1:00 AM
  const offpeakEnd = new Date('2026-02-03T00:00:00.000Z');   // IST 5:30 AM
  
  const offpeakSlots = await Slot.find({
    startTime: { $gte: offpeakStart, $lt: offpeakEnd }
  }).countDocuments();
  
  console.log(`Total slots in Offpeak range (UTC 19:30 prev-00:00): ${offpeakSlots}`);
  console.log('Expected: ~27 slots per unit (9 half-hours × 3 durations)');
  
  console.log('\n' + '='.repeat(70));
  console.log('\n✅ Verification complete!\n');
  
  await mongoose.disconnect();
}

verifyFix().catch(err => {
  console.error('❌ Error:', err);
  process.exit(1);
});
