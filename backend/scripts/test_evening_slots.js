const mongoose = require('mongoose');
const { ObjectId } = require('mongodb');
require('dotenv').config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const Slot = require('../models/Slot');
  
  console.log('\n=== EVENING SLOTS DIAGNOSTIC ===\n');
  
  const eveningSlots = await Slot.find({
    date: new Date('2026-01-29'),
    unit: new ObjectId('6978a17084259f3febde9cda')
  })
  .select('startTime endTime price category status')
  .sort('startTime')
  .lean();
  
  console.log('Total slots for Unit 1 (basketball):', eveningSlots.length);
  
  console.log('\n=== ALL EVENING CATEGORY SLOTS ===\n');
  const eveningCat = eveningSlots.filter(s => s.category === 'evening');
  eveningCat.forEach((s, i) => {
    const start = s.startTime.toISOString().substr(11, 5);
    const end = s.endTime.toISOString().substr(11, 5);
    console.log(`${i+1}. ${start}-${end} | ₹${s.price} | status:${s.status}`);
  });
  console.log(`\nTotal evening category slots: ${eveningCat.length}`);
  
  console.log('\n=== Slots starting >= 16:00 (potential evening overlap) ===\n');
  
  eveningSlots.filter(s => s.startTime.getUTCHours() >= 16).forEach((s, i) => {
    const start = s.startTime.toISOString().substr(11, 5);
    const end = s.endTime.toISOString().substr(11, 5);
    const overlaps = (
      s.startTime < new Date('2026-01-30T00:00:00.000Z') && 
      s.endTime > new Date('2026-01-29T18:00:00.000Z')
    );
    console.log(`${i+1}. ${start}-${end} | ₹${s.price} | cat:${s.category || 'null'} | status:${s.status} | overlaps evening: ${overlaps ? '✅ YES' : '❌ NO'}`);
  });
  
  console.log('\n=== QUERY TEST ===\n');
  
  // Test the exact query used in sync
  const testQuery = {
    date: { $gte: new Date('2026-01-29T00:00:00.000Z'), $lt: new Date('2026-01-30T00:00:00.000Z') },
    unit: new ObjectId('6978a17084259f3febde9cda'),
    status: { $in: ['available', 'closed'] },
    startTime: { $lt: new Date('2026-01-30T00:00:00.000Z') },
    endTime: { $gt: new Date('2026-01-29T18:00:00.000Z') }
  };
  
  const matched = await Slot.countDocuments(testQuery);
  console.log('Slots matching overlap query (18:00-24:00):', matched);
  console.log('\nExpected: ~32 slots (all slots overlapping evening)');
  console.log('Actual:', matched);
  console.log(matched === 3 ? '❌ BUG CONFIRMED - Only 3 matched!' : matched > 25 ? '✅ FIXED - Correct count!' : '⚠️ UNEXPECTED COUNT');
  
  process.exit(0);
}).catch(e => {
  console.error('Error:', e);
  process.exit(1);
});
