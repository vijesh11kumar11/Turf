const mongoose = require('mongoose');
require('dotenv').config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const Slot = require('../models/Slot');
  
  console.log('\n📊 Analyzing Badminton Slot Dates...\n');
  
  // Get all badminton slots
  const allSlots = await Slot.find({ 'metadata.sport': 'badminton' })
    .select('date startTime endTime status price metadata')
    .sort('date')
    .lean();
  
  console.log('Total badminton slots:', allSlots.length);
  
  if(allSlots.length > 0) {
    // Group by date
    const byDate = {};
    allSlots.forEach(s => {
      const dateKey = s.date.toISOString().split('T')[0];
      if(!byDate[dateKey]) {
        byDate[dateKey] = [];
      }
      byDate[dateKey].push(s);
    });
    
    console.log('\n📅 Slots by Date:');
    Object.keys(byDate).sort().forEach(date => {
      console.log(`  ${date}: ${byDate[date].length} slots`);
    });
    
    console.log('\n🗓️ Today is: 2026-01-29');
    console.log('❓ Slots from previous dates (should be in history):');
    Object.keys(byDate).sort().forEach(date => {
      if(date < '2026-01-29') {
        console.log(`  ⚠️ ${date}: ${byDate[date].length} slots (OLD - should be archived!)`);
      } else if(date === '2026-01-29') {
        console.log(`  ✅ ${date}: ${byDate[date].length} slots (TODAY - OK to reset)`);
      } else {
        console.log(`  📅 ${date}: ${byDate[date].length} slots (FUTURE - preserve)`);
      }
    });
  }
  
  process.exit(0);
}).catch(e => { 
  console.error(e); 
  process.exit(1); 
});
