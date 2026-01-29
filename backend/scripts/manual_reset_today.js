const mongoose = require('mongoose');
require('dotenv').config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const Slot = require('../models/Slot');
  
  console.log('\n🗑️  DELETING ALL SLOTS FOR JAN 29, 2026...\n');
  
  const result = await Slot.deleteMany({
    date: {
      $gte: new Date('2026-01-29T00:00:00.000Z'),
      $lt: new Date('2026-01-30T00:00:00.000Z')
    }
  });
  
  console.log(`✅ Deleted ${result.deletedCount} slots`);
  console.log('\n💡 Now run generation again in the app:');
  console.log('   1. Go to Create Slots screen');
  console.log('   2. Click "Generate Slots"');
  console.log('   3. All 280 slots should be inserted (no duplicates)');
  console.log('   4. Then test Stadium View pricing');
  
  process.exit(0);
}).catch(e => {
  console.error('Error:', e);
  process.exit(1);
});
