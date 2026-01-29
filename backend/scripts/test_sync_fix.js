const mongoose = require('mongoose');
require('dotenv').config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const Slot = require('../models/Slot');
  const SlotRule = require('../models/SlotRule');
  
  console.log('\n🔍 ========== PRE-FIX VERIFICATION ==========\n');
  
  // Check current state
  const rules = await SlotRule.find({
    date_start: { $lte: new Date('2026-01-29') },
    date_end: { $gte: new Date('2026-01-29') }
  }).lean();
  
  const slots = await Slot.find({
    date: {
      $gte: new Date('2026-01-29T00:00:00.000Z'),
      $lt: new Date('2026-01-30T00:00:00.000Z')
    }
  }).lean();
  
  console.log('📋 SlotRules for Jan 29:', rules.length);
  if(rules.length > 0) {
    console.log('   Categories:', [...new Set(rules.map(r => r.metadata?.category || 'none'))]);
    console.log('   Sample:', rules.slice(0, 3).map(r => ({
      action: r.action,
      price: r.price,
      category: r.metadata?.category,
      sport: r.metadata?.sport
    })));
  }
  
  console.log('\n💾 Slot documents for Jan 29:', slots.length);
  if(slots.length > 0) {
    console.log('   Categories:', [...new Set(slots.map(s => s.category || s.metadata?.category || 'none'))]);
    console.log('   Sample:', slots.slice(0, 3).map(s => ({
      time: new Date(s.startTime).toISOString().substr(11, 5),
      price: s.price,
      category: s.category,
      status: s.status
    })));
  }
  
  console.log('\n📊 SYNC STATUS:');
  if(rules.length > 0 && slots.length === 0) {
    console.log('❌ OUT OF SYNC!');
    console.log('   SlotRules exist but Slot DB is empty');
    console.log('   💡 This is the bug we just fixed!');
    console.log('\n✅ After fix: "Save & Apply Changes" will auto-generate slots');
  } else if(rules.length === 0 && slots.length === 0) {
    console.log('✅ Both empty - sync is fine (need to create rules first)');
  } else if(rules.length > 0 && slots.length > 0) {
    console.log('✅ Both have data - checking if categories match...');
    const ruleCats = new Set(rules.map(r => r.metadata?.category || 'none'));
    const slotCats = new Set(slots.map(s => s.category || s.metadata?.category || 'none'));
    console.log('   Rule categories:', Array.from(ruleCats));
    console.log('   Slot categories:', Array.from(slotCats));
    
    const allMatch = Array.from(ruleCats).every(cat => slotCats.has(cat));
    if(allMatch) {
      console.log('   ✅ Categories match!');
    } else {
      console.log('   ⚠️ Some categories missing in slots');
    }
  }
  
  console.log('\n🧪 NEXT TEST STEPS:');
  console.log('1. Go to Stadium View in app');
  console.log('2. Set base price (e.g., ₹100)');
  console.log('3. Set evening price (e.g., ₹200, 6PM-12AM)');
  console.log('4. Click "Save & Apply Changes"');
  console.log('5. Check backend logs for "AUTO-GENERATING SLOTS FROM RULES"');
  console.log('6. Verify slots are created with correct categories');
  console.log('\n🔍 Expected result:');
  console.log('   - Backend should auto-generate ~280 slots');
  console.log('   - Slots should have categories (base, evening, etc.)');
  console.log('   - SlotRule and Slot DB should be in sync');
  
  process.exit(0);
}).catch(e => {
  console.error('Error:', e);
  process.exit(1);
});
