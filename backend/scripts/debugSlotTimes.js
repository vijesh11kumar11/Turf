// Debug script to check slot times and date fields for badminton
const mongoose = require('mongoose');
require('dotenv').config();
const Slot = require('../models/Slot');
const Owner = require('../models/Owner');

async function debugSlotTimes() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Find owner
    const owner = await Owner.findOne({ phone: '3333333333' });
    if (!owner) {
      console.log('❌ Owner not found');
      process.exit(1);
    }
    console.log(`👤 Owner: ${owner.ownerId}\n`);

    // Get all badminton slots for Feb 4
    const slots = await Slot.find({
      owner: owner._id,
      sport: 'badminton',
      date: { 
        $gte: new Date('2026-02-04T00:00:00.000Z'),
        $lt: new Date('2026-02-05T00:00:00.000Z')
      }
    }).sort({ startTime: 1 });

    console.log(`📊 Found ${slots.length} badminton slots for Feb 4 UTC\n`);

    // Group slots by hour
    const slotsByHour = {};
    slots.forEach(slot => {
      const hour = slot.startTime.getUTCHours();
      const key = `${hour.toString().padStart(2, '0')}:${slot.startTime.getUTCMinutes().toString().padStart(2, '0')}`;
      if (!slotsByHour[key]) {
        slotsByHour[key] = [];
      }
      slotsByHour[key].push(slot);
    });

    console.log('⏰ Slots by UTC time:');
    Object.keys(slotsByHour).sort().forEach(time => {
      const count = slotsByHour[time].length;
      const sample = slotsByHour[time][0];
      const istDate = new Date(sample.startTime.getTime() + 5.5 * 60 * 60 * 1000);
      const istHour = istDate.getUTCHours();
      const istMin = istDate.getUTCMinutes();
      console.log(`  ${time} UTC (${istHour}:${istMin.toString().padStart(2, '0')} IST): ${count} slots - status: ${sample.status}, price: ₹${sample.price}, date field: ${sample.date.toISOString().split('T')[0]}`);
    });

    console.log('\n🔍 Checking offpeak time range (19:30 UTC - 00:30 UTC):');
    const offpeakSlots = await Slot.find({
      owner: owner._id,
      sport: 'badminton',
      date: {
        $gte: new Date('2026-02-04T00:00:00.000Z'),
        $lt: new Date('2026-02-05T00:00:00.000Z')
      },
      $or: [
        {
          startTime: { $gte: new Date('2026-02-04T19:30:00.000Z') },
          endTime: { $lte: new Date('2026-02-05T00:00:00.000Z') }
        },
        {
          startTime: { $gte: new Date('2026-02-04T00:00:00.000Z') },
          endTime: { $lte: new Date('2026-02-04T00:30:00.000Z') }
        }
      ]
    }).sort({ startTime: 1 });

    console.log(`  Found ${offpeakSlots.length} slots in offpeak range`);
    if (offpeakSlots.length > 0) {
      console.log('  First 5:');
      offpeakSlots.slice(0, 5).forEach(s => {
        console.log(`    ${s.startTime.toISOString().substr(11, 5)} UTC - ${s.status} ₹${s.price} - date: ${s.date.toISOString().split('T')[0]}`);
      });
    }

    console.log('\n🔍 Checking what the sync query would find:');
    const queryDate = new Date('2026-02-04');
    const dateStart = new Date(queryDate.setUTCHours(0, 0, 0, 0));
    const dateEnd = new Date(queryDate.setUTCHours(24, 0, 0, 0));
    
    const rangeStart = new Date('2026-02-04T19:30:00.000Z');
    const rangeEnd = new Date('2026-02-05T00:30:00.000Z');
    
    const syncQueryResult = await Slot.find({
      owner: owner._id,
      date: { $gte: dateStart, $lt: dateEnd },
      unit: { $in: slots.map(s => s.unit) },
      status: { $in: ['available', 'closed'] },
      startTime: { $lt: rangeEnd },
      endTime: { $gt: rangeStart }
    });

    console.log(`  Sync query would match: ${syncQueryResult.length} slots`);
    if (syncQueryResult.length > 0) {
      console.log('  First 5:');
      syncQueryResult.slice(0, 5).forEach(s => {
        console.log(`    ${s.startTime.toISOString()} - ${s.status} ₹${s.price}`);
      });
    }

    // Check if there are slots with Feb 5 date but Feb 4 19:30 UTC time
    console.log('\n🔍 Checking for slots with date mismatch (Feb 5 date but Feb 4 time):');
    const mismatchSlots = await Slot.find({
      owner: owner._id,
      sport: 'badminton',
      date: {
        $gte: new Date('2026-02-05T00:00:00.000Z'),
        $lt: new Date('2026-02-06T00:00:00.000Z')
      },
      startTime: {
        $gte: new Date('2026-02-04T19:30:00.000Z'),
        $lt: new Date('2026-02-05T00:00:00.000Z')
      }
    });

    if (mismatchSlots.length > 0) {
      console.log(`  ⚠️ FOUND ${mismatchSlots.length} MISMATCHED SLOTS!`);
      console.log('  These slots have date=Feb 5 but startTime on Feb 4');
      mismatchSlots.slice(0, 5).forEach(s => {
        console.log(`    Date: ${s.date.toISOString().split('T')[0]}, StartTime: ${s.startTime.toISOString()}, Status: ${s.status}, Price: ₹${s.price}`);
      });
    } else {
      console.log('  ✅ No mismatched slots found');
    }

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

debugSlotTimes();
