const mongoose = require('mongoose');
const { ObjectId } = require('mongodb');
require('dotenv').config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const Slot = require('../models/Slot');
  
  console.log('\n=== EVENING GENERATION VERIFICATION ===\n');
  
  const allSlots = await Slot.find({
    date: new Date('2026-01-29'),
    unit: new ObjectId('6978a17084259f3febde9cda') // basketball unit 1
  })
  .select('startTime endTime price category createdAt')
  .sort('startTime')
  .lean();
  
  console.log('Total slots for Jan 29, Unit 1:', allSlots.length);
  console.log('\n📋 SLOTS BY HOUR:\n');
  
  const byHour = {};
  allSlots.forEach(s => {
    const h = s.startTime.getUTCHours();
    if(!byHour[h]) byHour[h] = [];
    byHour[h].push(s);
  });
  
  for(let h=0; h<24; h++) {
    const slots = byHour[h] || [];
    if(slots.length === 0) continue;
    
    const categoryCounts = {};
    slots.forEach(s => {
      const cat = s.category || 'null';
      categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    });
    
    const hourStr = String(h).padStart(2, '0') + ':00';
    const catStr = Object.entries(categoryCounts).map(([k,v]) => `${k}:${v}`).join(', ');
    const isEvening = h >= 18;
    console.log(`  ${hourStr} | ${String(slots.length).padStart(3)} slots | ${catStr} ${isEvening ? '← SHOULD BE EVENING' : ''}`);
  }
  
  console.log('\n🎯 EXPECTED VS ACTUAL:');
  const eveningSlots = allSlots.filter(s => s.startTime.getUTCHours() >= 18);
  const eveningCategorySlots = eveningSlots.filter(s => s.category === 'evening');
  const eveningPriceSlots = eveningSlots.filter(s => s.price === 200);
  
  console.log('  Slots 18:00-23:59: ' + eveningSlots.length);
  console.log('  With category=evening: ' + eveningCategorySlots.length);
  console.log('  With price=₹200: ' + eveningPriceSlots.length);
  
  console.log('\n🔍 SAMPLE EVENING SLOTS (first 5):');
  eveningSlots.slice(0, 5).forEach((s, i) => {
    const start = s.startTime.toISOString().substr(11, 5);
    const end = s.endTime.toISOString().substr(11, 5);
    const age = ((Date.now() - new Date(s.createdAt).getTime()) / 1000 / 60).toFixed(1);
    console.log(`  ${i+1}. ${start}-${end} | ₹${s.price} | cat:${s.category || 'null'} | created ${age}min ago`);
  });
  
  console.log('\n💡 DIAGNOSIS:');
  if(eveningCategorySlots.length === 0) {
    console.log('❌ NO evening category slots found!');
    console.log('   Either:');
    console.log('   1. Generation never created them');
    console.log('   2. They were duplicates and insertMany skipped them silently');
    console.log('   3. Reset Today didn\'t delete old slots before generation');
  } else if(eveningCategorySlots.length < 30) {
    console.log(`⚠️  Only ${eveningCategorySlots.length} evening slots (expected ~32 per unit)`);
    console.log('   Some evening slots were NOT inserted (likely duplicates)');
  } else {
    console.log('✅ Evening slots exist with correct category');
    console.log('   But sync still failed to update them - query bug!');
  }
  
  process.exit(0);
}).catch(e => {
  console.error('Error:', e);
  process.exit(1);
});
