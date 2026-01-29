const mongoose = require('mongoose');
require('dotenv').config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const Slot = require('./models/Slot');
  const TodaySlotHistory = require('./models/TodaySlotHistory');

  const TODAY = new Date('2026-01-29T00:00:00.000Z');
  const TOMORROW = new Date('2026-01-30T00:00:00.000Z');

  console.log('\n========================================');
  console.log('📅 TODAY DATE CHECK: Jan 29, 2026');
  console.log('========================================\n');

  // Check slots for TODAY
  console.log('=== SLOTS FOR TODAY (Jan 29) ===');
  const todaySlots = await Slot.find({
    date: { $gte: TODAY, $lt: TOMORROW }
  }).lean();
  console.log('Total slots for TODAY:', todaySlots.length);

  if(todaySlots.length > 0) {
    const bySport = {};
    todaySlots.forEach(s => {
      const sport = s.metadata?.sport || s.sportType || 'unknown';
      bySport[sport] = (bySport[sport] || 0) + 1;
    });
    console.log('By Sport:', bySport);
  } else {
    console.log('❌ NO SLOTS FOR TODAY!');
  }

  // Check all slots grouped by date
  console.log('\n=== ALL SLOTS BY DATE ===');
  const allSlots = await Slot.find({}).lean();
  const byDate = {};
  allSlots.forEach(s => {
    const dateStr = s.date ? new Date(s.date).toISOString().split('T')[0] : 'no-date';
    byDate[dateStr] = (byDate[dateStr] || 0) + 1;
  });
  console.log('Slots by date:', byDate);

  // Check TodaySlotHistory collection
  console.log('\n=== TODAYSLOTHISTORY COLLECTION ===');
  const historyDocs = await TodaySlotHistory.find({}).lean();
  console.log('Total history documents:', historyDocs.length);

  if(historyDocs.length > 0) {
    console.log('\nHistory breakdown:');
    const historyByDate = {};
    const historyBySport = {};
    
    historyDocs.forEach(h => {
      const dateStr = h.date ? new Date(h.date).toISOString().split('T')[0] : 'no-date';
      historyByDate[dateStr] = (historyByDate[dateStr] || 0) + 1;
      
      const sport = h.metadata?.sport || 'unknown';
      historyBySport[sport] = (historyBySport[sport] || 0) + 1;
    });
    
    console.log('By Date:', historyByDate);
    console.log('By Sport:', historyBySport);
    
    console.log('\nFirst 5 archived entries:');
    historyDocs.slice(0, 5).forEach((h, i) => {
      const dateStr = h.date ? new Date(h.date).toISOString().split('T')[0] : 'NO-DATE';
      const time = h.start_time || h.startTime || 'NO-TIME';
      console.log(`  ${i+1}. ${h.metadata?.sport || 'unknown'} | ${dateStr} | ${time} | Status:${h.status}`);
    });
  } else {
    console.log('❌ NO ARCHIVED SLOTS FOUND!');
  }

  console.log('\n========================================');
  console.log('📌 ARCHIVAL STATUS CHECK');
  console.log('========================================');
  
  // Check for OLD slots (before today) that should be archived
  const oldSlots = await Slot.find({
    date: { $lt: TODAY }
  }).lean();
  
  console.log('Old slots (before today) still in Slot collection:', oldSlots.length);
  if(oldSlots.length > 0) {
    const oldByDate = {};
    oldSlots.forEach(s => {
      const dateStr = s.date ? new Date(s.date).toISOString().split('T')[0] : 'no-date';
      oldByDate[dateStr] = (oldByDate[dateStr] || 0) + 1;
    });
    console.log('Old slots by date:', oldByDate);
    console.log('\n⚠️ WARNING: These old slots should be archived!');
  } else {
    console.log('✅ No old slots - archival is working OR no old data exists');
  }

  console.log('\n========================================');
  console.log('💡 SUMMARY');
  console.log('========================================');
  console.log('Slots for TODAY (Jan 29):', todaySlots.length + (todaySlots.length === 0 ? ' ❌' : ' ✅'));
  console.log('Old slots (before today):', oldSlots.length + (oldSlots.length > 0 ? ' ⚠️ Should be archived' : ' ✅'));
  console.log('Archived in TodaySlotHistory:', historyDocs.length + (historyDocs.length === 0 ? ' ❌ Empty' : ' ✅'));
  
  if(todaySlots.length === 0) {
    console.log('\n🎯 ACTION NEEDED: No slots for today - click Generate Slots');
  }
  
  if(oldSlots.length > 0 && historyDocs.length === 0) {
    console.log('\n⚠️ ARCHIVAL NOT WORKING: ' + oldSlots.length + ' old slots not archived');
  }

  process.exit(0);
}).catch(e => {
  console.error('Error:', e);
  process.exit(1);
});
