const mongoose = require('mongoose');
require('dotenv').config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const Slot = require('../models/Slot');
  const SlotRule = require('../models/SlotRule');
  
  console.log('\n=== DETAILED DATE ANALYSIS ===\n');
  
  // Check all slots by date
  const allSlots = await Slot.find({}).select('date startTime sportType metadata category').lean();
  
  console.log('Total slots in DB:', allSlots.length);
  
  const byDate = {};
  allSlots.forEach(s => {
    const dateStr = new Date(s.date).toISOString().split('T')[0];
    if (!byDate[dateStr]) byDate[dateStr] = [];
    byDate[dateStr].push(s);
  });
  
  console.log('\n📅 Slots by date:');
  Object.keys(byDate).sort().forEach(dateStr => {
    const slots = byDate[dateStr];
    const categories = {};
    slots.forEach(s => {
      const cat = s.category || s.metadata?.category || 'none';
      categories[cat] = (categories[cat] || 0) + 1;
    });
    console.log(`   ${dateStr}: ${slots.length} slots | categories: ${JSON.stringify(categories)}`);
  });
  
  // Check all rules by date
  const allRules = await SlotRule.find({}).select('date_start action metadata').lean();
  
  console.log('\n📋 SlotRules by date:');
  const rulesByDate = {};
  allRules.forEach(r => {
    const dateStr = r.date_start ? new Date(r.date_start).toISOString().split('T')[0] : 'no-date';
    if (!rulesByDate[dateStr]) rulesByDate[dateStr] = [];
    rulesByDate[dateStr].push(r);
  });
  
  Object.keys(rulesByDate).sort().forEach(dateStr => {
    const rules = rulesByDate[dateStr];
    const categories = {};
    rules.forEach(r => {
      const cat = r.metadata?.category || 'none';
      categories[cat] = (categories[cat] || 0) + 1;
    });
    console.log(`   ${dateStr}: ${rules.length} rules | categories: ${JSON.stringify(categories)}`);
  });
  
  console.log('\n🎯 TODAY (Jan 29, 2026):');
  const todaySlots = byDate['2026-01-29'] || [];
  const todayRules = rulesByDate['2026-01-29'] || [];
  console.log('   Slots:', todaySlots.length);
  console.log('   Rules:', todayRules.length);
  
  if (todaySlots.length === 0 && todayRules.length > 0) {
    console.log('\n❌ PROBLEM FOUND!');
    console.log('   Rules exist for Jan 29 but NO SLOTS exist!');
    console.log('   This means "Generate Slots" was never clicked after saving rules');
  } else if (todaySlots.length > 0 && todayRules.length === 0) {
    console.log('\n⚠️  Slots exist but no rules - unusual state');
  } else if (todaySlots.length === 0 && todayRules.length === 0) {
    console.log('\n✅ Both empty for today - need to generate');
  } else {
    console.log('\n⚠️  Both exist - checking if they match...');
    // Compare categories
    const slotCats = new Set();
    todaySlots.forEach(s => slotCats.add(s.category || s.metadata?.category || 'none'));
    const ruleCats = new Set();
    todayRules.forEach(r => ruleCats.add(r.metadata?.category || 'none'));
    
    console.log('   Slot categories:', Array.from(slotCats));
    console.log('   Rule categories:', Array.from(ruleCats));
  }
  
  process.exit(0);
}).catch(e => {
  console.error('Error:', e);
  process.exit(1);
});
