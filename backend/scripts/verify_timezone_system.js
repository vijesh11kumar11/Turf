const mongoose = require('mongoose');
const Slot = require('../models/Slot');
const Owner = require('../models/Owner');

async function verifyTimezoneSystem() {
  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');
    console.log('✅ Connected to MongoDB\n');

    // Find owner
    const owner = await Owner.findOne({ phone: '3333333333' });
    if (!owner) {
      console.log('❌ Owner not found');
      return;
    }
    console.log('👤 Owner:', owner.username, '(ID:', owner._id.toString(), ')\n');

    // Check basketball slots for today
    const today = new Date('2026-02-03T00:00:00.000Z');
    const tomorrow = new Date('2026-02-04T00:00:00.000Z');

    const slots = await Slot.find({
      owner: owner._id,
      date: { $gte: today, $lt: tomorrow }
    }).sort({ startTime: 1 }).limit(50).lean();

    console.log(`📊 Found ${slots.length} slots for 2026-02-03\n`);

    if (slots.length === 0) {
      console.log('⚠️ No slots found - database may be empty');
      return;
    }

    // Group by startTime hour (UTC)
    const byUTCHour = {};
    slots.forEach(s => {
      const utcHour = s.startTime.getUTCHours();
      const utcMin = s.startTime.getUTCMinutes();
      const key = `${utcHour.toString().padStart(2, '0')}:${utcMin.toString().padStart(2, '0')}`;
      
      if (!byUTCHour[key]) {
        byUTCHour[key] = { utc: key, slots: [] };
      }
      byUTCHour[key].slots.push(s);
    });

    console.log('🕐 TIMEZONE ANALYSIS:');
    console.log('='.repeat(80));
    console.log('UTC Time | IST Time | Slots | Status Breakdown');
    console.log('-'.repeat(80));

    Object.keys(byUTCHour).sort().forEach(utcKey => {
      const data = byUTCHour[utcKey];
      const [utcH, utcM] = utcKey.split(':').map(Number);
      
      // Convert UTC to IST (add 5:30)
      const istMinutes = (utcH * 60 + utcM + 330) % 1440;
      const istH = Math.floor(istMinutes / 60);
      const istM = istMinutes % 60;
      const istTime = `${istH.toString().padStart(2, '0')}:${istM.toString().padStart(2, '0')}`;
      
      // Count status
      const statusCount = {};
      data.slots.forEach(s => {
        statusCount[s.status] = (statusCount[s.status] || 0) + 1;
      });
      const statusStr = Object.entries(statusCount)
        .map(([status, count]) => `${status}:${count}`)
        .join(' ');
      
      console.log(`${utcKey}    | ${istTime}   | ${data.slots.length.toString().padStart(5)} | ${statusStr}`);
    });

    console.log('='.repeat(80));
    console.log('\n📋 CATEGORY MAPPING TEST:');
    console.log('If Morning (6 AM-12 PM IST) is correctly closed:');
    console.log('  - UTC 00:30-06:00 should be CLOSED ✓');
    console.log('  - UTC 06:30-18:00 should be AVAILABLE ✓');
    console.log('  - UTC 18:30-00:00 should be AVAILABLE ✓\n');

    // Check specific time ranges
    const morningUTCStart = new Date('2026-02-03T00:30:00.000Z');
    const morningUTCEnd = new Date('2026-02-03T06:30:00.000Z');
    
    const morningSlots = slots.filter(s => 
      s.startTime >= morningUTCStart && s.startTime < morningUTCEnd
    );
    
    const closedCount = morningSlots.filter(s => s.status === 'closed').length;
    const availableCount = morningSlots.filter(s => s.status === 'available').length;
    
    console.log('🔍 MORNING VERIFICATION (UTC 00:30-06:30 = IST 06:00-12:00):');
    console.log(`   Total slots in range: ${morningSlots.length}`);
    console.log(`   Closed: ${closedCount}`);
    console.log(`   Available: ${availableCount}`);
    
    if (closedCount === morningSlots.length && morningSlots.length > 0) {
      console.log('   ✅ SUCCESS - All morning slots are correctly closed!');
    } else if (closedCount > 0) {
      console.log('   ⚠️  PARTIAL - Some morning slots are closed, but not all');
    } else {
      console.log('   ❌ FAILED - Morning slots are NOT closed');
    }

    // Sample some actual slots
    console.log('\n📝 SAMPLE SLOTS (first 10):');
    slots.slice(0, 10).forEach((s, i) => {
      const utcTime = s.startTime.toISOString().substr(11, 5);
      const istMinutes = (s.startTime.getUTCHours() * 60 + s.startTime.getUTCMinutes() + 330) % 1440;
      const istH = Math.floor(istMinutes / 60);
      const istM = istMinutes % 60;
      const istTime = `${istH.toString().padStart(2, '0')}:${istM.toString().padStart(2, '0')}`;
      
      console.log(`   ${i+1}. UTC ${utcTime} = IST ${istTime} | ${s.status.padEnd(9)} | dur:${s.durationMinutes}min | ₹${s.price}`);
    });

  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await mongoose.disconnect();
    console.log('\n👋 Disconnected from MongoDB');
  }
}

verifyTimezoneSystem();
