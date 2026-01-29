const mongoose = require('mongoose');
require('dotenv').config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const Slot = require('../models/Slot');
  const SlotRule = require('../models/SlotRule');
  const Owner = require('../models/Owner');
  
  const owner = await Owner.findOne({ email: '33333@gmail.com' });
  if (!owner) {
    console.log('❌ Owner not found');
    process.exit(1);
  }
  
  console.log('✅ Owner:', owner.email);
  
  // 1. Delete ALL football slots for this owner
  console.log('\n⚽ Deleting ALL football slots...');
  const footballDeleteResult = await Slot.deleteMany({
    owner: owner._id,
    'metadata.sport': 'football'
  });
  console.log('  Deleted:', footballDeleteResult.deletedCount, 'football slots');
  
  // 2. Delete old badminton slots (before Jan 29, 2026)
  const jan29Start = new Date('2026-01-29T00:00:00.000Z');
  console.log('\n🏸 Deleting badminton slots before Jan 29, 2026...');
  const oldBadmintonDeleteResult = await Slot.deleteMany({
    owner: owner._id,
    'metadata.sport': 'badminton',
    startTime: { $lt: jan29Start }
  });
  console.log('  Deleted:', oldBadmintonDeleteResult.deletedCount, 'old badminton slots');
  
  // 3. Also clean up SlotRules for football (optional)
  console.log('\n📋 Deleting football SlotRules...');
  const footballRulesDeleteResult = await SlotRule.deleteMany({
    owner: owner._id,
    'metadata.sport': 'football'
  });
  console.log('  Deleted:', footballRulesDeleteResult.deletedCount, 'football rules');
  
  // 4. Delete old badminton rules
  console.log('\n📋 Deleting old badminton SlotRules...');
  const oldBadmintonRulesDeleteResult = await SlotRule.deleteMany({
    owner: owner._id,
    'metadata.sport': 'badminton',
    date_start: { $lt: '2026-01-29' }
  });
  console.log('  Deleted:', oldBadmintonRulesDeleteResult.deletedCount, 'old badminton rules');
  
  console.log('\n✅ Cleanup complete!');
  
  process.exit(0);
}).catch(e => { console.error(e); process.exit(1); });
