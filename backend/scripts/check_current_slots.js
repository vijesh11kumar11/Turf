const mongoose = require('mongoose');
require('dotenv').config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const Slot = require('../models/Slot');
  
  const allSlots = await Slot.find({
    date: {
      $gte: new Date('2026-01-29T00:00:00.000Z'),
      $lt: new Date('2026-01-30T00:00:00.000Z')
    }
  }).lean();
  
  console.log('\n=== JAN 29 SLOTS CURRENTLY IN DATABASE ===');
  console.log('Total slots:', allSlots.length);
  
  if (allSlots.length === 0) {
    console.log('\n✅ Database is EMPTY - ready for generation');
  } else {
    const bySport = {};
    allSlots.forEach(s => {
      const sport = s.metadata?.sport || s.sportType || 'unknown';
      bySport[sport] = (bySport[sport] || 0) + 1;
    });
    console.log('\nBy sport:', bySport);
    
    console.log('\nFirst 10 slots:');
    allSlots.slice(0, 10).forEach((s, i) => {
      const time = new Date(s.startTime).toISOString().substr(11, 5);
      const created = new Date(s.createdAt);
      const age = ((Date.now() - created.getTime()) / 1000 / 60).toFixed(1);
      console.log(`  ${i+1}. ${s.metadata?.sport || s.sportType} | ${time} | Rs${s.price} | ${s.status} | ${age}min ago`);
    });
    
    console.log('\n⚠️ SLOTS STILL EXIST! You must have regenerated after I deleted them.');
  }
  
  process.exit(0);
}).catch(e => {
  console.error('Error:', e);
  process.exit(1);
});
