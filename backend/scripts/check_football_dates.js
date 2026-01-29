const mongoose = require('mongoose');
require('dotenv').config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const Slot = require('../models/Slot');
  const Owner = require('../models/Owner');
  
  const owner = await Owner.findOne({ email: '33333@gmail.com' });
  if (!owner) {
    console.log('❌ Owner not found');
    process.exit(1);
  }
  
  console.log('✅ Owner:', owner.email);
  
  // Check football slots
  const footballSlots = await Slot.find({
    owner: owner._id,
    'metadata.sport': 'football'
  }).select('startTime createdAt metadata').lean();
  
  console.log('\n⚽ Football Slots:');
  console.log('  Total:', footballSlots.length);
  
  if (footballSlots.length > 0) {
    // Group by date
    const byDate = {};
    footballSlots.forEach(s => {
      const date = new Date(s.startTime).toISOString().slice(0, 10);
      if (!byDate[date]) byDate[date] = 0;
      byDate[date]++;
    });
    
    console.log('\n📅 By startTime date:');
    Object.keys(byDate).sort().forEach(date => {
      console.log('  ', date, ':', byDate[date], 'slots');
    });
    
    // Check creation dates
    console.log('\n🕐 Creation timestamps (first 5):');
    footballSlots.slice(0, 5).forEach((s, i) => {
      console.log(`  ${i+1}. Created:`, new Date(s.createdAt).toISOString(), '| StartTime:', new Date(s.startTime).toISOString());
    });
  }
  
  // Check badminton slots
  const badmintonSlots = await Slot.find({
    owner: owner._id,
    'metadata.sport': 'badminton'
  }).select('startTime createdAt metadata').lean();
  
  console.log('\n🏸 Badminton Slots:');
  console.log('  Total:', badmintonSlots.length);
  
  if (badmintonSlots.length > 0) {
    const byDate = {};
    badmintonSlots.forEach(s => {
      const date = new Date(s.startTime).toISOString().slice(0, 10);
      if (!byDate[date]) byDate[date] = 0;
      byDate[date]++;
    });
    
    console.log('\n📅 By startTime date:');
    Object.keys(byDate).sort().forEach(date => {
      console.log('  ', date, ':', byDate[date], 'slots');
    });
  }
  
  process.exit(0);
}).catch(e => { console.error(e); process.exit(1); });
