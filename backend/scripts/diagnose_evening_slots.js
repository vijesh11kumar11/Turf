require('dotenv').config();
const mongoose = require('mongoose');
const Slot = require('../models/Slot');

async function diagnoseEveningSlots() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    const targetDate = new Date('2026-01-29T00:00:00.000Z');
    const nextDay = new Date(targetDate);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);

    console.log('🔍 DIAGNOSTIC: EVENING SLOTS INVESTIGATION');
    console.log('===========================================\n');

    // Find all slots for today
    const allSlots = await Slot.find({
      date: { $gte: targetDate, $lt: nextDay }
    }).select('date startTime endTime durationMinutes price status category metadata').lean();

    console.log(`📊 Total slots for ${targetDate.toISOString().split('T')[0]}: ${allSlots.length}\n`);

    // Group by hour
    const byHour = {};
    allSlots.forEach(slot => {
      const hour = new Date(slot.startTime).getUTCHours();
      if (!byHour[hour]) byHour[hour] = [];
      byHour[hour].push(slot);
    });

    // Show distribution
    console.log('📈 HOURLY DISTRIBUTION:');
    for (let h = 0; h < 24; h++) {
      const count = byHour[h]?.length || 0;
      console.log(`  Hour ${String(h).padStart(2, '0')}:00 → ${count} slots`);
    }

    // Focus on evening slots (18:00-24:00)
    console.log('\n🌆 EVENING SLOTS DETAILED VIEW (18:00-24:00):');
    console.log('================================================\n');

    const eveningSlots = allSlots.filter(s => {
      const hour = new Date(s.startTime).getUTCHours();
      return hour >= 18;
    });

    console.log(`Found ${eveningSlots.length} evening slots\n`);

    if (eveningSlots.length > 0) {
      console.log('Sample evening slots:');
      eveningSlots.slice(0, 10).forEach((slot, i) => {
        console.log(`\n  ${i + 1}. Slot ${slot._id}`);
        console.log(`     Date: ${slot.date?.toISOString()}`);
        console.log(`     Start: ${new Date(slot.startTime).toISOString()}`);
        console.log(`     End: ${new Date(slot.endTime).toISOString()}`);
        console.log(`     Duration: ${slot.durationMinutes} min`);
        console.log(`     Price: ₹${slot.price}`);
        console.log(`     Status: ${slot.status}`);
        console.log(`     Category: ${slot.category || 'none'}`);
        console.log(`     Metadata: ${JSON.stringify(slot.metadata)}`);
      });
    }

    // Test sync query
    console.log('\n\n🧪 TESTING SYNC QUERY:');
    console.log('========================\n');

    const rangeStart = new Date(targetDate);
    rangeStart.setUTCHours(18, 0, 0, 0);
    const rangeEnd = new Date(targetDate);
    rangeEnd.setUTCHours(24, 0, 0, 0); // This will be midnight of next day

    console.log('Query: { startTime: { $gte:', rangeStart.toISOString(), ', $lt:', rangeEnd.toISOString(), '} }');

    const queryResult = await Slot.find({
      date: { $gte: targetDate, $lt: nextDay },
      startTime: { $gte: rangeStart, $lt: rangeEnd }
    }).select('startTime price').lean();

    console.log(`\n✅ Query matched: ${queryResult.length} slots`);

    if (queryResult.length === 0 && eveningSlots.length > 0) {
      console.log('\n🚨 CRITICAL ERROR DETECTED:');
      console.log('   - Evening slots exist in database:', eveningSlots.length);
      console.log('   - But sync query finds:', queryResult.length);
      console.log('\n💡 DIAGNOSIS:');
      console.log('   The sync query is incorrect! It\'s not finding evening slots.');
      console.log('\n📝 First evening slot details:');
      const first = eveningSlots[0];
      console.log('   startTime:', new Date(first.startTime).toISOString());
      console.log('   Expected range start:', rangeStart.toISOString());
      console.log('   Comparison: startTime >= rangeStart?', new Date(first.startTime) >= rangeStart);
    }

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

diagnoseEveningSlots();
