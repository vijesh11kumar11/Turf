const mongoose = require('mongoose');
require('dotenv').config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const SlotRule = require('../models/SlotRule');
  const Owner = require('../models/Owner');
  
  const owner = await Owner.findOne({ email: '33333@gmail.com' });
  if (!owner) {
    console.log('❌ Owner not found');
    process.exit(1);
  }
  
  console.log('✅ Owner:', owner.email);
  
  // Check SlotRules for today
  const rules = await SlotRule.find({
    owner: owner._id,
    date_start: '2026-01-29'
  }).select('action price date_start metadata unit time_ranges').lean();
  
  console.log('\n📋 SlotRules for Jan 29, 2026:');
  console.log('  Total:', rules.length);
  
  if (rules.length > 0) {
    const bySport = {};
    rules.forEach(r => {
      const sport = r.metadata?.sport || 'unknown';
      if (!bySport[sport]) bySport[sport] = { price: 0, close: 0, other: 0 };
      if (r.action === 'PRICE') bySport[sport].price++;
      else if (r.action === 'CLOSE') bySport[sport].close++;
      else bySport[sport].other++;
    });
    
    console.log('\n📊 By sport and action:');
    Object.keys(bySport).forEach(sport => {
      console.log(`  ${sport}: ${bySport[sport].price} PRICE, ${bySport[sport].close} CLOSE, ${bySport[sport].other} OTHER`);
    });
    
    console.log('\n🔍 Sample rules (first 3):');
    rules.slice(0, 3).forEach((r, i) => {
      console.log(`  ${i+1}.`, r.action, r.metadata?.sport, '₹' + (r.price || 0), 'time_ranges:', r.time_ranges?.length || 0);
    });
  } else {
    console.log('  ❌ No rules found for today!');
  }
  
  process.exit(0);
}).catch(e => { console.error(e); process.exit(1); });
