/**
 * Check Week Slot Status - verify if CLOSE rules are reflected in Slot documents
 * Run: node scripts/checkWeekSlotStatus.js
 */
require('dotenv').config();
const mongoose = require('mongoose');

async function main() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    const Slot = require('../models/Slot');
    const Owner = require('../models/Owner');

    const owner = await Owner.findOne({ phone: '3333333333' });
    if (!owner) { console.log('❌ Test owner not found'); return; }
    console.log('👤 Owner:', owner.username);

    // Basketball unit IDs
    const basketballUnits = ['6978a17084259f3febde9cda', '6978a17084259f3febde9cdc'];

    console.log('\n📅 Checking Week 2025-02-10 slots for Basketball units:');
    console.log('='.repeat(70));

    // Get slots for one day of the week
    const testDate = new Date('2025-02-10');
    const nextDay = new Date('2025-02-11');

    for (const unitId of basketballUnits) {
      console.log(`\n🏀 Unit: ${unitId}`);
      
      const slots = await Slot.find({
        owner: owner._id,
        unit: unitId,
        date: { $gte: testDate, $lt: nextDay }
      }).sort({ time_start: 1 });

      console.log(`   Total slots: ${slots.length}`);

      // Group by status
      const openSlots = slots.filter(s => s.status === 'open' || !s.status);
      const closedSlots = slots.filter(s => s.status === 'closed');
      const bookedSlots = slots.filter(s => s.status === 'booked');

      // Group by price
      const withPrice = slots.filter(s => s.price != null);
      const priceValues = [...new Set(withPrice.map(s => s.price))];

      console.log(`   Status breakdown:`);
      console.log(`     - Open: ${openSlots.length}`);
      console.log(`     - Closed: ${closedSlots.length}`);
      console.log(`     - Booked: ${bookedSlots.length}`);
      console.log(`   Price values: ${priceValues.join(', ') || 'none'}`);

      // Check Evening slots specifically (6PM-12AM IST = 18:00-24:00 IST)
      // In UTC: 12:30-18:30
      console.log(`\n   📍 Evening slots (6PM-12AM IST / 12:30-18:30 UTC):`);
      const eveningSlots = slots.filter(s => {
        const hour = parseInt(s.time_start.split(':')[0]);
        const min = parseInt(s.time_start.split(':')[1]);
        const totalMins = hour * 60 + min;
        // 12:30 UTC = 750 mins, 18:30 UTC = 1110 mins
        return totalMins >= 750 && totalMins < 1110;
      });
      
      console.log(`     Total evening slots: ${eveningSlots.length}`);
      const eveningClosed = eveningSlots.filter(s => s.status === 'closed');
      const eveningOpen = eveningSlots.filter(s => s.status === 'open' || !s.status);
      console.log(`     - Closed: ${eveningClosed.length}`);
      console.log(`     - Open: ${eveningOpen.length}`);

      // Show sample evening slots
      console.log(`\n   📋 Sample evening slots:`);
      eveningSlots.slice(0, 5).forEach(s => {
        console.log(`     ${s.time_start}-${s.time_end}: status=${s.status || 'undefined'}, price=${s.price}`);
      });
    }

    // Also check what the actual slot times are stored as
    console.log('\n\n📊 SLOT TIME DISTRIBUTION (first basketball unit):');
    const allSlots = await Slot.find({
      owner: owner._id,
      unit: basketballUnits[0],
      date: { $gte: testDate, $lt: nextDay }
    }).sort({ time_start: 1 });

    const timeGroups = {};
    allSlots.forEach(s => {
      const hour = s.time_start.split(':')[0];
      if (!timeGroups[hour]) timeGroups[hour] = { count: 0, statuses: new Set(), prices: new Set() };
      timeGroups[hour].count++;
      timeGroups[hour].statuses.add(s.status || 'undefined');
      if (s.price) timeGroups[hour].prices.add(s.price);
    });

    console.log('Hour | Count | Statuses | Prices');
    console.log('-'.repeat(50));
    Object.entries(timeGroups).sort((a,b) => parseInt(a[0]) - parseInt(b[0])).forEach(([hour, info]) => {
      console.log(`${hour.padStart(2,'0')}:xx | ${info.count.toString().padStart(5)} | ${[...info.statuses].join(',')} | ${[...info.prices].join(',') || '-'}`);
    });

  } catch (err) {
    console.error('❌ Error:', err);
  } finally {
    await mongoose.disconnect();
    console.log('\n✅ Disconnected from MongoDB');
  }
}

main();
