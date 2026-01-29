require('dotenv').config();
const mongoose = require('mongoose');
const Slot = require('../models/Slot');

async function checkGenerationTime() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Find latest generated slots
    const latestSlots = await Slot.find()
      .sort({ createdAt: -1 })
      .limit(10)
      .select('createdAt startTime endTime price unit');

    console.log('📅 LATEST 10 SLOTS BY CREATION TIME:');
    console.log('=====================================\n');
    
    latestSlots.forEach(slot => {
      console.log(`Created: ${slot.createdAt.toISOString()}`);
      console.log(`  Time: ${slot.startTime.toISOString().substr(11, 5)} - ${slot.endTime.toISOString().substr(11, 5)}`);
      console.log(`  Price: ₹${slot.price}, Unit: ${slot.unit}`);
      console.log('---');
    });

    // Check if ANY slots exist with hours >= 18
    const eveningSlots = await Slot.find({
      startTime: {
        $gte: new Date('2026-01-29T18:00:00Z'),
        $lt: new Date('2026-01-30T00:00:00Z')
      }
    }).limit(5);

    console.log('\n🌆 EVENING SLOTS (18:00-24:00):');
    console.log(`Found: ${eveningSlots.length} slots\n`);

    if (eveningSlots.length > 0) {
      eveningSlots.forEach(slot => {
        console.log(`Time: ${slot.startTime.toISOString().substr(11, 5)} - ${slot.endTime.toISOString().substr(11, 5)}`);
        console.log(`  Price: ₹${slot.price}, Status: ${slot.status}`);
      });
    }

    // Check latest generation stats
    const totalSlots = await Slot.countDocuments();
    console.log(`\n📊 TOTAL SLOTS IN DB: ${totalSlots}`);

    mongoose.connection.close();
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

checkGenerationTime();
