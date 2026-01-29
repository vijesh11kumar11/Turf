const mongoose = require('mongoose');
require('dotenv').config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const Slot = require('../models/Slot');
  const SlotRule = require('../models/SlotRule');
  
  console.log('\n=== CHECKING SLOTRULE ↔ SLOT SYNC ===\n');
  
  // Check SlotRules
  const allRules = await SlotRule.find({}).lean();
  console.log('📋 SLOTRULE Collection:', allRules.length, 'rules');
  
  if (allRules.length > 0) {
    const rulesBySport = {};
    const rulesByAction = {};
    allRules.forEach(r => {
      const sport = r.metadata?.sport || 'unknown';
      rulesBySport[sport] = (rulesBySport[sport] || 0) + 1;
      rulesByAction[r.action] = (rulesByAction[r.action] || 0) + 1;
    });
    console.log('   By Sport:', rulesBySport);
    console.log('   By Action:', rulesByAction);
    
    console.log('\n   Sample rules:');
    allRules.slice(0, 5).forEach((r, i) => {
      console.log(`   ${i+1}. ${r.action} | Rs${r.price || 0} | sport:${r.metadata?.sport || 'none'} | category:${r.metadata?.category || 'none'} | date:${r.date_start ? r.date_start.toISOString().split('T')[0] : 'none'}`);
    });
  }
  
  // Check Slots
  const allSlots = await Slot.find({}).lean();
  console.log('\n💾 SLOT Collection:', allSlots.length, 'slots');
  
  if (allSlots.length > 0) {
    const slotsBySport = {};
    const slotsByCategory = {};
    allSlots.forEach(s => {
      const sport = s.metadata?.sport || s.sportType || 'unknown';
      slotsBySport[sport] = (slotsBySport[sport] || 0) + 1;
      const cat = s.category || s.metadata?.category || 'none';
      slotsByCategory[cat] = (slotsByCategory[cat] || 0) + 1;
    });
    console.log('   By Sport:', slotsBySport);
    console.log('   By Category:', slotsByCategory);
    
    console.log('\n   Sample slots:');
    allSlots.slice(0, 5).forEach((s, i) => {
      const time = s.startTime ? new Date(s.startTime).toISOString().substr(11, 5) : 'NO-TIME';
      console.log(`   ${i+1}. ${s.metadata?.sport || s.sportType} | ${time} | Rs${s.price} | category:${s.category || s.metadata?.category || 'none'} | status:${s.status}`);
    });
  }
  
  console.log('\n=== SYNC STATUS ===');
  console.log('SlotRules:', allRules.length);
  console.log('Slots:    ', allSlots.length);
  
  if (allRules.length === 0 && allSlots.length === 0) {
    console.log('\n✅ BOTH EMPTY - In sync (but need to generate)');
  } else if (allRules.length > 0 && allSlots.length === 0) {
    console.log('\n❌ OUT OF SYNC!');
    console.log('   SlotRules exist but Slots are empty');
    console.log('   💡 This means:');
    console.log('      - Stadium View changes were saved to SlotRule');
    console.log('      - But "Generate Slots" was never clicked');
    console.log('      - OR slots were deleted but rules remain');
    console.log('\n   🔧 FIX: Click "Generate Slots" to create Slot documents from rules');
  } else if (allRules.length === 0 && allSlots.length > 0) {
    console.log('\n❌ OUT OF SYNC!');
    console.log('   Slots exist but SlotRules are empty');
    console.log('   This should not happen in normal flow');
  } else {
    console.log('\n⚠️  BOTH EXIST - checking if categories match...');
    
    // Check if categories in SlotRules match Slots
    const ruleCategories = new Set();
    allRules.forEach(r => {
      if (r.metadata?.category) ruleCategories.add(r.metadata.category);
    });
    
    const slotCategories = new Set();
    allSlots.forEach(s => {
      if (s.category) slotCategories.add(s.category);
      if (s.metadata?.category) slotCategories.add(s.metadata.category);
    });
    
    console.log('   Rule categories:', Array.from(ruleCategories));
    console.log('   Slot categories:', Array.from(slotCategories));
  }
  
  process.exit(0);
}).catch(e => {
  console.error('Error:', e);
  process.exit(1);
});
