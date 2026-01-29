const mongoose = require('mongoose');
require('dotenv').config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const Slot = require('../models/Slot');
  const Owner = require('../models/Owner');
  
  // Find the test owner
  const owner = await Owner.findOne({ email: 'owner_test@example.com' });
  if (!owner) {
    console.log('❌ Owner not found');
    process.exit(1);
  }
  
  console.log('✅ Owner found:', owner.ownerId);
  console.log('   Owner _id:', owner._id);
  
  // Check slots for today (Jan 29, 2026)
  const today = new Date('2026-01-29T00:00:00.000Z');
  const tomorrow = new Date('2026-01-30T00:00:00.000Z');
  
  console.log('\n🔍 Query window:', today, 'to', tomorrow);
  
  const slots = await Slot.find({
    owner: owner._id,
    startTime: { $gte: today, $lt: tomorrow }
  }).select('startTime price status metadata sportType owner').lean();
  
  console.log('\n📅 Slots for Jan 29, 2026 (owner filter):');
  console.log('  Total:', slots.length);
  
  // Also check ALL slots for today (no owner filter)
  const allSlots = await Slot.find({
    startTime: { $gte: today, $lt: tomorrow }
  }).select('startTime price status metadata sportType owner').lean();
  
  console.log('\n📅 ALL Slots for Jan 29, 2026 (no owner filter):');
  console.log('  Total:', allSlots.length);
  
  if (allSlots.length > 0) {
    const byOwner = {};
    allSlots.forEach(s => {
      const ownerId = s.owner?.toString() || 'unknown';
      if (!byOwner[ownerId]) byOwner[ownerId] = 0;
      byOwner[ownerId]++;
    });
    
    console.log('\n👥 By owner:');
    Object.keys(byOwner).forEach(o => {
      const match = o === owner._id.toString() ? '✅ YOUR OWNER' : '';
      console.log('  ', o, ':', byOwner[o], match);
    });
  }
  
  if (slots.length > 0) {
    const bySport = {};
    slots.forEach(s => {
      const sport = s.metadata?.sport || s.sportType || 'unknown';
      if (!bySport[sport]) bySport[sport] = 0;
      bySport[sport]++;
    });
    
    console.log('\n📊 By sport (your owner):');
    Object.keys(bySport).forEach(sport => {
      console.log('  ' + sport + ':', bySport[sport]);
    });
    
    console.log('\n🔍 Sample (first 3):');
    slots.slice(0, 3).forEach(s => {
      console.log('  -', new Date(s.startTime).toISOString(), '₹' + s.price, s.status, s.metadata?.sport || s.sportType);
    });
  } else {
    console.log('\n❌ No slots found for your owner!');
    console.log('   This means slots in DB belong to a different owner');
  }
  
  process.exit(0);
}).catch(e => { console.error(e); process.exit(1); });
