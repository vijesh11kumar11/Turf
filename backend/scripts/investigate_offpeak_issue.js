const mongoose = require('mongoose');
const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');
const Owner = require('../models/Owner');
const TurfUnit = require('../models/TurfUnit');

async function investigate() {
  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');
    console.log('✅ Connected to MongoDB\n');

    // Find the owner
    const owner = await Owner.findOne({ phone: '3333333333' });
    if (!owner) {
      console.log('❌ Owner not found');
      return;
    }
    console.log(`📌 Owner ID: ${owner._id}\n`);

    // Check SlotRules for basketball offpeak
    const rules = await SlotRule.find({
      owner: owner._id,
      date: new Date('2026-02-03'),
      'metadata.sport': 'Basketball'
    }).sort({ createdAt: 1 });

    console.log(`📋 Total SlotRules for Basketball on 2026-02-03: ${rules.length}\n`);
    
    rules.forEach((rule, idx) => {
      console.log(`Rule ${idx + 1}:`);
      console.log(`  ID: ${rule._id}`);
      console.log(`  Action: ${rule.action}`);
      console.log(`  Category: ${rule.metadata?.category || 'none'}`);
      console.log(`  Price: ${rule.price || 'N/A'}`);
      console.log(`  Time ranges:`);
      rule.time_ranges.forEach(tr => {
        console.log(`    ${tr.start} - ${tr.end} (UTC)`);
        
        // Convert to IST for display
        const [startHour, startMin] = tr.start.split(':').map(Number);
        const [endHour, endMin] = tr.end.split(':').map(Number);
        
        const startISTMin = (startHour * 60 + startMin + 330) % 1440;
        const endISTMin = (endHour * 60 + endMin + 330) % 1440;
        
        const startISTHour = Math.floor(startISTMin / 60);
        const startISTMinute = startISTMin % 60;
        const endISTHour = Math.floor(endISTMin / 60);
        const endISTMinute = endISTMin % 60;
        
        console.log(`    = IST ${String(startISTHour).padStart(2, '0')}:${String(startISTMinute).padStart(2, '0')} - ${String(endISTHour).padStart(2, '0')}:${String(endISTMinute).padStart(2, '0')}`);
      });
      console.log('');
    });

    // Get all basketball slots for Feb 3
    const slots = await Slot.find({
      owner: owner._id,
      date: new Date('2026-02-03'),
      sportType: 'basketball'
    }).sort({ startTime: 1 }).populate('unit', 'name');

    console.log(`\n📊 Total Basketball Slots on 2026-02-03: ${slots.length}\n`);

    // Group by status and category
    const byStatus = {};
    const byCategory = {};
    const byStatusAndCategory = {};

    slots.forEach(slot => {
      // By status
      byStatus[slot.status] = (byStatus[slot.status] || 0) + 1;
      
      // By category
      const cat = slot.category || 'none';
      byCategory[cat] = (byCategory[cat] || 0) + 1;
      
      // By status AND category
      const key = `${slot.status}-${cat}`;
      byStatusAndCategory[key] = (byStatusAndCategory[key] || 0) + 1;
    });

    console.log('📈 Status breakdown:');
    Object.entries(byStatus).forEach(([status, count]) => {
      console.log(`  ${status}: ${count}`);
    });

    console.log('\n📈 Category breakdown:');
    Object.entries(byCategory).forEach(([cat, count]) => {
      console.log(`  ${cat}: ${count}`);
    });

    console.log('\n📈 Status + Category breakdown:');
    Object.entries(byStatusAndCategory).forEach(([key, count]) => {
      console.log(`  ${key}: ${count}`);
    });

    // Show OFFPEAK slots in detail
    console.log('\n\n🔍 DETAILED OFFPEAK SLOTS ANALYSIS:');
    console.log('=' .repeat(80));
    
    const offpeakSlots = slots.filter(s => s.category === 'offpeak');
    console.log(`\nTotal offpeak slots: ${offpeakSlots.length}`);
    
    if (offpeakSlots.length > 0) {
      const offpeakClosed = offpeakSlots.filter(s => s.status === 'closed');
      const offpeakAvailable = offpeakSlots.filter(s => s.status === 'available');
      
      console.log(`  Closed: ${offpeakClosed.length}`);
      console.log(`  Available: ${offpeakAvailable.length}`);
      
      console.log('\n📍 First 10 offpeak slots (showing IST times):');
      offpeakSlots.slice(0, 10).forEach(slot => {
        const utcStart = new Date(slot.startTime);
        const utcEnd = new Date(slot.endTime);
        
        // Convert to IST (add 330 minutes)
        const istStart = new Date(utcStart.getTime() + 330 * 60000);
        const istEnd = new Date(utcEnd.getTime() + 330 * 60000);
        
        console.log(`  ${slot.status.padEnd(10)} | ${slot.unit.name.padEnd(12)} | IST ${istStart.toISOString().substr(11, 5)}-${istEnd.toISOString().substr(11, 5)} | UTC ${utcStart.toISOString().substr(11, 5)}-${utcEnd.toISOString().substr(11, 5)} | ${slot.duration}min | ₹${slot.price}`);
      });
      
      if (offpeakAvailable.length > 0) {
        console.log('\n⚠️  AVAILABLE offpeak slots (SHOULD BE CLOSED):');
        offpeakAvailable.slice(0, 10).forEach(slot => {
          const utcStart = new Date(slot.startTime);
          const utcEnd = new Date(slot.endTime);
          const istStart = new Date(utcStart.getTime() + 330 * 60000);
          const istEnd = new Date(utcEnd.getTime() + 330 * 60000);
          
          console.log(`  ${slot.unit.name.padEnd(12)} | IST ${istStart.toISOString().substr(11, 5)}-${istEnd.toISOString().substr(11, 5)} | UTC ${utcStart.toISOString().substr(11, 5)}-${utcEnd.toISOString().substr(11, 5)} | ${slot.duration}min`);
        });
      }
    } else {
      console.log('❌ NO OFFPEAK SLOTS FOUND! This is the problem!');
    }

    // Show EVENING slots in detail
    console.log('\n\n🔍 DETAILED EVENING SLOTS ANALYSIS:');
    console.log('='.repeat(80));
    
    const eveningSlots = slots.filter(s => s.category === 'evening');
    console.log(`\nTotal evening slots: ${eveningSlots.length}`);
    
    if (eveningSlots.length > 0) {
      const eveningClosed = eveningSlots.filter(s => s.status === 'closed');
      const eveningAvailable = eveningSlots.filter(s => s.status === 'available');
      
      console.log(`  Closed: ${eveningClosed.length}`);
      console.log(`  Available: ${eveningAvailable.length}`);
      
      if (eveningClosed.length > 0) {
        console.log('\n❌ CLOSED evening slots (SHOULD BE AVAILABLE - this is the bug!):');
        eveningClosed.slice(0, 15).forEach(slot => {
          const utcStart = new Date(slot.startTime);
          const utcEnd = new Date(slot.endTime);
          const istStart = new Date(utcStart.getTime() + 330 * 60000);
          const istEnd = new Date(utcEnd.getTime() + 330 * 60000);
          
          console.log(`  ${slot.unit.name.padEnd(12)} | IST ${istStart.toISOString().substr(11, 5)}-${istEnd.toISOString().substr(11, 5)} | UTC ${utcStart.toISOString().substr(11, 5)}-${utcEnd.toISOString().substr(11, 5)} | ${slot.duration}min | ₹${slot.price}`);
        });
      }
    }

    console.log('\n\n🎯 DIAGNOSIS:');
    console.log('='.repeat(80));
    console.log('Expected behavior:');
    console.log('  - Offpeak slots (IST 1:00-6:00 AM) should be CLOSED');
    console.log('  - All other slots should be AVAILABLE');
    console.log('');
    console.log('What we found:');
    console.log(`  - ${offpeakSlots.filter(s => s.status === 'closed').length} offpeak slots are closed ✓`);
    console.log(`  - ${offpeakSlots.filter(s => s.status === 'available').length} offpeak slots are available ❌`);
    console.log(`  - ${eveningSlots.filter(s => s.status === 'closed').length} evening slots are closed ❌ (WRONG!)`);
    console.log(`  - ${eveningSlots.filter(s => s.status === 'available').length} evening slots are available ✓`);

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await mongoose.disconnect();
  }
}

investigate();
