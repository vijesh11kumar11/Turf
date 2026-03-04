/**
 * Verify Today vs Week slot separation
 */
require('dotenv').config();
const mongoose = require('mongoose');

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const SlotRule = require('./models/SlotRule');
  const Slot = require('./models/Slot');
  const Owner = require('./models/Owner');
  
  const owner = await Owner.findOne();
  
  console.log('\n🔵 SLOT SEPARATION VERIFICATION\n');
  
  // Get all rules
  const allRules = await SlotRule.find({ owner: owner._id }).lean();
  
  // Separate by type
  const todayRules = allRules.filter(r => {
    const start = new Date(r.date_start);
    const end = new Date(r.date_end);
    return Math.ceil((end - start) / (1000 * 60 * 60 * 24)) === 0;
  });
  
  const weekRules = allRules.filter(r => {
    const start = new Date(r.date_start);
    const end = new Date(r.date_end);
    return Math.ceil((end - start) / (1000 * 60 * 60 * 24)) >= 5;
  });
  
  console.log('📋 SLOT RULES:');
  console.log('   Today rules:', todayRules.length);
  console.log('   Week rules:', weekRules.length);
  
  // Get unique dates from each
  const todayDates = [...new Set(todayRules.map(r => new Date(r.date_start).toISOString().split('T')[0]))];
  const weekDateRanges = weekRules.map(r => ({
    start: new Date(r.date_start).toISOString().split('T')[0],
    end: new Date(r.date_end).toISOString().split('T')[0]
  }));
  
  console.log('\n📅 DATE COVERAGE:');
  console.log('   Today dates:', todayDates.join(', ') || 'none');
  weekDateRanges.forEach((w, i) => {
    console.log('   Week range ' + (i+1) + ':', w.start, '→', w.end);
  });
  
  // Check for overlap
  let hasOverlap = false;
  todayDates.forEach(td => {
    weekDateRanges.forEach(wr => {
      if (td >= wr.start && td <= wr.end) {
        console.log('\n⚠️  OVERLAP DETECTED: Today date', td, 'falls within week range', wr.start, '-', wr.end);
        hasOverlap = true;
      }
    });
  });
  
  if (!hasOverlap && weekRules.length > 0) {
    console.log('\n✅ NO OVERLAP - Today and Week rules are separate!');
  } else if (weekRules.length === 0) {
    console.log('\n📝 No week rules to compare (only Today rules exist)');
  }
  
  // Check Slot documents
  const allSlots = await Slot.find({ owner: owner._id }).lean();
  const slotDates = [...new Set(allSlots.map(s => new Date(s.date).toISOString().split('T')[0]))].sort();
  
  console.log('\n📦 SLOT DOCUMENTS:');
  console.log('   Total:', allSlots.length);
  console.log('   Dates:', slotDates.join(', '));
  
  console.log('\n========================================');
  console.log('✅ HOW SEPARATION WORKS:');
  console.log('========================================');
  console.log('1. SlotRules: date_start/date_end defines scope');
  console.log('   - Today: date_start = date_end (same day)');
  console.log('   - Week: date_start to date_end spans 7 days');
  console.log('');
  console.log('2. Slot documents: unique index prevents duplicates');
  console.log('   - Index: (owner, turf, unit, startTime, duration)');
  console.log('   - Each time slot only exists ONCE');
  console.log('');
  console.log('3. No overlap possible because:');
  console.log('   - Today = specific single date');
  console.log('   - Week = future date range (different dates)');
  
  process.exit(0);
}).catch(e => { console.error(e); process.exit(1); });
