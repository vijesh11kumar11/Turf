// Find what slots actually exist
const mongoose = require('mongoose');
require('dotenv').config();
const Slot = require('../models/Slot');
const Owner = require('../models/Owner');

async function findActualSlots() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    const owner = await Owner.findOne({ phone: '3333333333' });
    if (!owner) {
      console.log('❌ Owner not found');
      process.exit(1);
    }
    console.log(`👤 Owner: ${owner.ownerId}\n`);

    // Find ALL slots for this owner
    const allSlots = await Slot.find({ owner: owner._id }).sort({ date: 1, startTime: 1 });
    console.log(`📊 Total slots for owner: ${allSlots.length}\n`);

    // Group by date field
    const slotsByDate = {};
    allSlots.forEach(slot => {
      const dateKey = slot.date.toISOString().split('T')[0];
      if (!slotsByDate[dateKey]) {
        slotsByDate[dateKey] = { total: 0, byStatus: {}, bySport: {} };
      }
      slotsByDate[dateKey].total++;
      slotsByDate[dateKey].byStatus[slot.status] = (slotsByDate[dateKey].byStatus[slot.status] || 0) + 1;
      slotsByDate[dateKey].bySport[slot.sport] = (slotsByDate[dateKey].bySport[slot.sport] || 0) + 1;
    });

    console.log('📅 Slots grouped by date field:');
    Object.keys(slotsByDate).sort().forEach(date => {
      const info = slotsByDate[date];
      console.log(`\n  Date: ${date}`);
      console.log(`    Total: ${info.total} slots`);
      console.log(`    By status:`, info.byStatus);
      console.log(`    By sport:`, info.bySport);
    });

    // Focus on badminton slots
    const badmintonSlots = allSlots.filter(s => s.sport === 'badminton');
    console.log(`\n\n🏸 Badminton slots: ${badmintonSlots.length} total`);
    
    if (badmintonSlots.length > 0) {
      const firstSlot = badmintonSlots[0];
      const lastSlot = badmintonSlots[badmintonSlots.length - 1];
      
      console.log(`\n  First slot:`);
      console.log(`    date field: ${firstSlot.date.toISOString()}`);
      console.log(`    startTime: ${firstSlot.startTime.toISOString()}`);
      console.log(`    endTime: ${firstSlot.endTime.toISOString()}`);
      console.log(`    status: ${firstSlot.status}, price: ₹${firstSlot.price}`);
      
      console.log(`\n  Last slot:`);
      console.log(`    date field: ${lastSlot.date.toISOString()}`);
      console.log(`    startTime: ${lastSlot.startTime.toISOString()}`);
      console.log(`    endTime: ${lastSlot.endTime.toISOString()}`);
      console.log(`    status: ${lastSlot.status}, price: ₹${lastSlot.price}`);

      // Check time distribution
      const timeDistribution = {};
      badmintonSlots.forEach(slot => {
        const hour = slot.startTime.getUTCHours();
        timeDistribution[hour] = (timeDistribution[hour] || 0) + 1;
      });

      console.log(`\n  Distribution by UTC hour:`);
      Object.keys(timeDistribution).sort((a, b) => parseInt(a) - parseInt(b)).forEach(hour => {
        const istHour = (parseInt(hour) + 5) % 24 + (parseInt(hour) >= 18.5 ? 1 : 0);
        console.log(`    ${hour.padStart(2, '0')}:xx UTC (≈${istHour}:xx IST): ${timeDistribution[hour]} slots`);
      });

      // Check Feb 4 vs Feb 5 IST
      console.log(`\n  Checking date field distribution:`);
      const feb4IST_UTC = new Date('2026-02-03T18:30:00.000Z'); // Feb 4 00:00 IST
      const feb5IST_UTC = new Date('2026-02-04T18:30:00.000Z'); // Feb 5 00:00 IST
      const feb6IST_UTC = new Date('2026-02-05T18:30:00.000Z'); // Feb 6 00:00 IST

      const feb4Count = badmintonSlots.filter(s => s.date >= feb4IST_UTC && s.date < feb5IST_UTC).length;
      const feb5Count = badmintonSlots.filter(s => s.date >= feb5IST_UTC && s.date < feb6IST_UTC).length;
      
      console.log(`    Date = Feb 4 IST (2026-02-03T18:30 to 2026-02-04T18:30 UTC): ${feb4Count} slots`);
      console.log(`    Date = Feb 5 IST (2026-02-04T18:30 to 2026-02-05T18:30 UTC): ${feb5Count} slots`);
    }

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

findActualSlots();
