// Check actual slot field names
const mongoose = require('mongoose');
require('dotenv').config();
const Slot = require('../models/Slot');
const Owner = require('../models/Owner');

async function checkSlotFields() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    const owner = await Owner.findOne({ phone: '3333333333' });
    console.log(`👤 Owner: ${owner.ownerId}\n`);

    // Get a sample slot
    const sampleSlot = await Slot.findOne({ owner: owner._id });
    
    if (sampleSlot) {
      console.log('📋 Sample slot fields:');
      console.log(JSON.stringify(sampleSlot.toObject(), null, 2));
    } else {
      console.log('❌ No slots found');
    }

    // Count slots by sportType
    const sportCounts = await Slot.aggregate([
      { $match: { owner: owner._id } },
      { $group: { _id: '$sportType', count: { $sum: 1 } } }
    ]);

    console.log('\n📊 Slots by sportType:');
    sportCounts.forEach(item => {
      console.log(`  ${item._id || 'undefined'}: ${item.count} slots`);
    });

    // Check badminton slots specifically
    const badmintonSlots = await Slot.find({
      owner: owner._id,
      sportType: 'badminton'
    });

    console.log(`\n🏸 Badminton slots (using sportType): ${badmintonSlots.length}`);

    if (badmintonSlots.length > 0) {
      console.log('\n  First 3 badminton slots:');
      badmintonSlots.slice(0, 3).forEach(s => {
        console.log(`    ${s.date.toISOString().substr(0, 10)} ${s.startTime.toISOString().substr(11, 5)} UTC - ${s.status} ₹${s.price} - sportType: ${s.sportType}`);
      });
    }

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

checkSlotFields();
