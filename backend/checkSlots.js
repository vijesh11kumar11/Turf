const mongoose = require('mongoose');
require('dotenv').config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const Slot = require('./models/Slot');
  
  const count = await Slot.countDocuments({ 
    'metadata.sport': 'basketball',
    date: new Date('2026-01-28')
  });
  
  console.log('\n📊 Basketball Slot Documents for 2026-01-28:', count);
  
  if(count === 0) {
    console.log('\n❌ NO SLOT DOCUMENTS EXIST!');
    console.log('✅ You need to click "Generate Slots" button first to create them.');
    console.log('\n📝 Workflow:');
    console.log('   1. Click "Generate Slots" (creates Slot documents)');
    console.log('   2. Then "Save & Apply Changes" will work (updates Slot prices)');
  } else {
    console.log('\n✅ Slot documents exist. Save & Apply Changes should work.');
    
    // Show sample slots
    const samples = await Slot.find({ 
      'metadata.sport': 'basketball',
      date: new Date('2026-01-28')
    }).limit(3).select('startTime endTime price status').lean();
    
    console.log('\n📋 Sample slots:');
    samples.forEach(s => {
      console.log(`   ${s.startTime.toISOString().slice(11, 16)} - ${s.endTime.toISOString().slice(11, 16)}: ₹${s.price} (${s.status})`);
    });
  }
  
  process.exit(0);
}).catch(e => { 
  console.error('Error:', e.message); 
  process.exit(1); 
});
