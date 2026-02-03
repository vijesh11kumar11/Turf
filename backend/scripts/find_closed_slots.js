const mongoose = require('mongoose');
const Slot = require('../models/Slot');

async function findClosedSlots() {
  await mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');
  
  console.log('\n=== FINDING CLOSED SLOTS FOR FEB 3, 2026 ===\n');
  
  const closedSlots = await Slot.find({
    date: { $gte: new Date('2026-02-03T00:00:00Z'), $lt: new Date('2026-02-04T00:00:00Z') },
    status: 'closed'
  }).sort({ startTime: 1 }).limit(20).lean();
  
  console.log('Total closed slots:', closedSlots.length);
  console.log('\nFirst 20 closed slots by start time:');
  
  closedSlots.forEach((slot, i) => {
    if (!slot.startTime || !slot.endTime) {
      console.log(`${i+1}. INVALID SLOT - missing startTime/endTime`);
      return;
    }
    
    const startUTC = new Date(slot.startTime);
    const endUTC = new Date(slot.endTime);
    
    // Convert to IST (UTC + 330 minutes)
    const startIST = new Date(startUTC.getTime() + 330 * 60000);
    const endIST = new Date(endUTC.getTime() + 330 * 60000);
    
    const startUTCStr = `${String(startUTC.getUTCHours()).padStart(2,'0')}:${String(startUTC.getUTCMinutes()).padStart(2,'0')}`;
    const endUTCStr = `${String(endUTC.getUTCHours()).padStart(2,'0')}:${String(endUTC.getUTCMinutes()).padStart(2,'0')}`;
    
    const startISTStr = `${String(startIST.getUTCHours()).padStart(2,'0')}:${String(startIST.getUTCMinutes()).padStart(2,'0')}`;
    const endISTStr = `${String(endIST.getUTCHours()).padStart(2,'0')}:${String(endIST.getUTCMinutes()).padStart(2,'0')}`;
    
    console.log(`${i+1}. UTC: ${startUTCStr}-${endUTCStr} | IST: ${startISTStr}-${endISTStr} | Dur: ${slot.duration}min | Unit: ...${String(slot.unit).slice(-4)}`);
  });
  
  // Check what the SlotRules say
  const SlotRule = require('../models/SlotRule');
  const rules = await SlotRule.find({
    date: { $gte: new Date('2026-02-03T00:00:00Z'), $lt: new Date('2026-02-04T00:00:00Z') },
    action: 'CLOSE'
  }).lean();
  
  console.log('\n\n=== CLOSE RULES FOR FEB 3, 2026 ===');
  rules.forEach((rule, i) => {
    console.log(`\n${i+1}. Rule ID: ${rule._id}`);
    console.log(`   Action: ${rule.action}`);
    console.log(`   Unit: ...${String(rule.unit).slice(-4)}`);
    console.log(`   Category: ${rule.metadata?.category || 'none'}`);
    console.log(`   Time ranges:`);
    rule.metadata?.time_ranges?.forEach((range, j) => {
      console.log(`     ${j+1}. ${range.start} - ${range.end}`);
    });
  });
  
  await mongoose.disconnect();
}

findClosedSlots().catch(console.error);
