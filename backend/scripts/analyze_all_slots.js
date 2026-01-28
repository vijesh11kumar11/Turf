const mongoose = require('mongoose');
require('dotenv').config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const Slot = require('../models/Slot');
  
  console.log('\n🔍 ========== ALL SPORTS SLOT ANALYSIS ==========');
  console.log('📅 Today: 2026-01-29');
  console.log('================================================\n');
  
  // Get all unique sports
  const allSlots = await Slot.find({})
    .select('date metadata.sport')
    .lean();
  
  const sportCounts = {};
  const sportsByDate = {};
  
  allSlots.forEach(s => {
    const sport = s.metadata?.sport || 'unknown';
    const dateKey = s.date.toISOString().split('T')[0];
    
    // Count by sport
    if(!sportCounts[sport]) sportCounts[sport] = 0;
    sportCounts[sport]++;
    
    // Group by sport and date
    if(!sportsByDate[sport]) sportsByDate[sport] = {};
    if(!sportsByDate[sport][dateKey]) sportsByDate[sport][dateKey] = 0;
    sportsByDate[sport][dateKey]++;
  });
  
  console.log('📊 Total slots in database:', allSlots.length, '\n');
  
  Object.keys(sportCounts).sort().forEach(sport => {
    console.log(`🏀 ${sport.toUpperCase()}: ${sportCounts[sport]} slots`);
    
    if(sportsByDate[sport]) {
      Object.keys(sportsByDate[sport]).sort().forEach(date => {
        const count = sportsByDate[sport][date];
        let emoji = '📅';
        let label = '';
        
        if(date < '2026-01-29') {
          emoji = '⚠️';
          label = '(OLD - untouched by Reset)';
        } else if(date === '2026-01-29') {
          emoji = '🎯';
          label = '(TODAY - WILL BE RESET)';
        } else {
          emoji = '🔮';
          label = '(FUTURE - untouched)';
        }
        
        console.log(`   ${emoji} ${date}: ${count} slots ${label}`);
      });
    }
    console.log();
  });
  
  // Check for today's slots
  const todaySlots = allSlots.filter(s => s.date.toISOString().split('T')[0] === '2026-01-29');
  const oldSlots = allSlots.filter(s => s.date.toISOString().split('T')[0] < '2026-01-29');
  
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('📌 RESET TODAY IMPACT:');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  ✅ Today slots (will be deleted):', todaySlots.length);
  console.log('  ⏮️  Old slots (will remain safe):', oldSlots.length);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  
  if(todaySlots.length === 0) {
    console.log('💡 No slots exist for today (Jan 29)');
    console.log('   Reset Today will show: "No slots to delete"');
  } else {
    console.log('⚠️  Reset Today will delete', todaySlots.length, 'slots from Jan 29');
  }
  
  if(oldSlots.length > 0) {
    console.log('✅ Old slots (' + oldSlots.length + ') will REMAIN UNTOUCHED');
    console.log('   (They are from previous dates and protected by date filter)');
  }
  
  process.exit(0);
}).catch(e => { 
  console.error(e); 
  process.exit(1); 
});
