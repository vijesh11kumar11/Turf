require('dotenv').config();
const mongoose = require('mongoose');
const Slot = require('../models/Slot');

async function checkAllDates() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Get all unique dates
    const allSlots = await Slot.aggregate([
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$date" } },
          count: { $sum: 1 },
          minStartTime: { $min: "$startTime" },
          maxStartTime: { $max: "$startTime" }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    console.log('📅 ALL DATES IN SLOT COLLECTION:');
    console.log('==================================\n');
    
    allSlots.forEach(item => {
      console.log(`Date: ${item._id}`);
      console.log(`  Count: ${item.count} slots`);
      console.log(`  Time Range: ${item.minStartTime.toISOString().substr(11, 5)} - ${item.maxStartTime.toISOString().substr(11, 5)}`);
      console.log('---');
    });

    console.log(`\n📊 TOTAL SLOTS: ${await Slot.countDocuments()}`);

    // Check specifically for 2026-01-29 evening slots
    const jan29Evening = await Slot.find({
      date: new Date('2026-01-29T00:00:00Z'),
      startTime: {
        $gte: new Date('2026-01-29T18:00:00Z')
      }
    });

    console.log(`\n🌆 Jan 29 Evening Slots (18:00+): ${jan29Evening.length}`);

    mongoose.connection.close();
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

checkAllDates();
