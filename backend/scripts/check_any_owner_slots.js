const mongoose = require('mongoose');
require('dotenv').config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const Slot = require('../models/Slot');
  const Owner = require('../models/Owner');
  
  // Find ANY owner
  const owners = await Owner.find({}).select('email ownerId phone _id').lean();
  
  console.log('\n👥 All Owners in database:');
  console.log('  Total:', owners.length);
  owners.forEach((o, i) => {
    console.log(`  ${i+1}.`, o.email || o.phone || 'unknown', '-', o.ownerId, '-', o._id);
  });
  
  if (owners.length === 0) {
    console.log('\n❌ NO OWNERS FOUND!');
    process.exit(1);
  }
  
  const owner = owners[0]; // Use first owner
  console.log('\n✅ Using owner:', owner.email || owner.phone);
  console.log('   Owner _id:', owner._id);
  
  // Check slots for today (Jan 29, 2026)
  const today = new Date('2026-01-29T00:00:00.000Z');
  const tomorrow = new Date('2026-01-30T00:00:00.000Z');
  
  const slots = await Slot.find({
    owner: owner._id,
    startTime: { $gte: today, $lt: tomorrow }
  }).select('startTime price status metadata sportType').lean();
  
  console.log('\n📅 Slots for Jan 29, 2026:');
  console.log('  Total:', slots.length);
  
  if (slots.length > 0) {
    const bySport = {};
    slots.forEach(s => {
      const sport = s.metadata?.sport || s.sportType || 'unknown';
      if (!bySport[sport]) bySport[sport] = 0;
      bySport[sport]++;
    });
    
    console.log('\n📊 By sport:');
    Object.keys(bySport).forEach(sport => {
      console.log('  ' + sport + ':', bySport[sport]);
    });
  }
  
  process.exit(0);
}).catch(e => { console.error(e); process.exit(1); });
