const mongoose = require('mongoose');
require('dotenv').config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const Slot = require('../models/Slot');
  
  const sport = process.argv[2] || 'badminton';
  const today = '2026-01-29';
  
  console.log('\n🔍 ========== RESET VERIFICATION ==========');
  console.log('🏀 Sport:', sport);
  console.log('📅 Today:', today);
  console.log('==========================================\n');
  
  // Get all slots for this sport
  const allSlots = await Slot.find({ 'metadata.sport': sport })
    .select('date startTime endTime status price')
    .sort('date')
    .lean();
  
  console.log('📊 Total', sport, 'slots:', allSlots.length);
  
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
    
    console.log('\n📅 Slots grouped by date:\n');
    Object.keys(byDate).sort().forEach(date => {
      const count = byDate[date].length;
      const isToday = date === today;
      const isPast = date < today;
      const isFuture = date > today;
      
      let emoji = '📅';
      let label = '';
      
      if(isPast) {
        emoji = '⚠️';
        label = '(OLD - should remain untouched by Reset Today)';
      } else if(isToday) {
        emoji = '🎯';
        label = '(TODAY - will be deleted by Reset Today)';
      } else if(isFuture) {
        emoji = '🔮';
        label = '(FUTURE - should remain untouched)';
      }
      
      console.log(`  ${emoji} ${date}: ${count} slots ${label}`);
    });
    
    // Summary
    const todayCount = byDate[today]?.length || 0;
    const oldCount = Object.keys(byDate).filter(d => d < today).reduce((sum, d) => sum + byDate[d].length, 0);
    const futureCount = Object.keys(byDate).filter(d => d > today).reduce((sum, d) => sum + byDate[d].length, 0);
    
    console.log('\n📊 Summary:');
    console.log('  📌 Today slots (will be reset):', todayCount);
    console.log('  ⏮️  Old slots (must remain):', oldCount);
    console.log('  ⏭️  Future slots (must remain):', futureCount);
    console.log('  🔢 Total:', allSlots.length);
    
    if(todayCount === 0) {
      console.log('\n💡 No slots for today - Reset Today will have nothing to delete (expected behavior)');
    } else {
      console.log('\n✅ Reset Today will delete', todayCount, 'slots from', today);
    }
    
    if(oldCount > 0) {
      console.log('⚠️  Old slots will remain untouched (they belong to previous dates)');
    }
  } else {
    console.log('\n✅ No slots found for', sport);
  }
  
  process.exit(0);
}).catch(e => { 
  console.error(e); 
  process.exit(1); 
});
