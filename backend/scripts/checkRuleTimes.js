/**
 * Check what time ranges are actually stored in SlotRule database
 * to debug the offpeak time mismatch issue
 */

const mongoose = require('mongoose');
const SlotRule = require('../models/SlotRule');
const Slot = require('../models/Slot');

async function checkRuleTimes() {
  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');
    console.log('\n🔍 ========== CHECKING SLOTRULE TIME RANGES ==========\n');

    // Find all rules for January 30, 2026
    const rules = await SlotRule.find({
      date_start: { $lte: new Date('2026-01-30T23:59:59Z') },
      date_end: { $gte: new Date('2026-01-30T00:00:00Z') }
    }).sort({ created_at: -1 }).limit(10);

    console.log(`📋 Found ${rules.length} rules for 2026-01-30\n`);

    rules.forEach((rule, i) => {
      console.log(`\n📌 Rule ${i+1}: ${rule._id}`);
      console.log(`   Action: ${rule.action}`);
      console.log(`   Price: ${rule.price || 'N/A'}`);
      console.log(`   Category: ${rule.metadata?.category || 'none'}`);
      console.log(`   Sport: ${rule.metadata?.sport || 'unknown'}`);
      console.log(`   Created: ${rule.created_at}`);
      console.log(`   Time Ranges:`);
      
      if(rule.time_ranges && rule.time_ranges.length > 0) {
        rule.time_ranges.forEach((tr, j) => {
          console.log(`      ${j+1}. ${tr.start} - ${tr.end}`);
          
          // Decode what these times mean
          const [sh, sm] = tr.start.split(':').map(Number);
          const [eh, em] = tr.end.split(':').map(Number);
          
          console.log(`         = ${sh}:${sm.toString().padStart(2,'0')} to ${eh}:${em.toString().padStart(2,'0')}`);
          
          // Convert to India time if interpreted as UTC
          const istOffset = 5.5 * 60; // 330 minutes
          const startMinTotal = sh * 60 + sm;
          const endMinTotal = eh * 60 + em;
          
          const istStartMin = (startMinTotal + istOffset) % (24 * 60);
          const istEndMin = (endMinTotal + istOffset) % (24 * 60);
          
          const istStartH = Math.floor(istStartMin / 60);
          const istStartM = istStartMin % 60;
          const istEndH = Math.floor(istEndMin / 60);
          const istEndM = istEndMin % 60;
          
          console.log(`         IF INTERPRETED AS UTC → IST: ${istStartH}:${istStartM.toString().padStart(2,'0')} to ${istEndH}:${istEndM.toString().padStart(2,'0')}`);
        });
      } else {
        console.log(`      (No time ranges - all day)`);
      }
    });

    // Now check actual slots for offpeak hours (1-6 AM IST = 01:00-06:00)
    console.log('\n\n🎰 ========== CHECKING ACTUAL SLOTS ==========\n');
    
    const offpeakSlotsIST = await Slot.find({
      date: { 
        $gte: new Date('2026-01-30T00:00:00Z'),
        $lt: new Date('2026-01-31T00:00:00Z')
      },
      startTime: {
        $gte: new Date('2026-01-30T01:00:00Z'), // 1 AM UTC
        $lt: new Date('2026-01-30T06:00:00Z')   // 6 AM UTC
      }
    }).sort({ startTime: 1 }).limit(5);

    console.log(`📊 Offpeak slots (1-6 AM UTC): ${offpeakSlotsIST.length}`);
    offpeakSlotsIST.forEach(s => {
      const istTime = new Date(s.startTime.getTime() + 330 * 60 * 1000);
      console.log(`   ${s.startTime.toISOString()} (IST: ${istTime.getHours()}:${istTime.getMinutes().toString().padStart(2,'0')}) - Status: ${s.status}, Price: ₹${s.price}`);
    });

    // Check evening slots (18:00-24:00 UTC)
    const eveningSlotsUTC = await Slot.find({
      date: { 
        $gte: new Date('2026-01-30T00:00:00Z'),
        $lt: new Date('2026-01-31T00:00:00Z')
      },
      startTime: {
        $gte: new Date('2026-01-30T18:00:00Z'), // 6 PM UTC
        $lt: new Date('2026-01-31T00:00:00Z')   // Midnight UTC
      }
    }).sort({ startTime: 1 }).limit(5);

    console.log(`\n📊 Evening slots (18:00-00:00 UTC): ${eveningSlotsUTC.length}`);
    eveningSlotsUTC.forEach(s => {
      const istTime = new Date(s.startTime.getTime() + 330 * 60 * 1000);
      console.log(`   ${s.startTime.toISOString()} (IST: ${istTime.getHours()}:${istTime.getMinutes().toString().padStart(2,'0')}) - Status: ${s.status}, Price: ₹${s.price}`);
    });

    // Count closed slots by time range
    console.log('\n\n📊 ========== CLOSED SLOTS BY TIME RANGE ==========\n');
    
    const closedByHour = {};
    const closedSlots = await Slot.find({
      date: { 
        $gte: new Date('2026-01-30T00:00:00Z'),
        $lt: new Date('2026-01-31T00:00:00Z')
      },
      status: 'closed'
    }).sort({ startTime: 1 });

    console.log(`Total closed slots: ${closedSlots.length}`);
    closedSlots.forEach(s => {
      const hour = s.startTime.getUTCHours();
      closedByHour[hour] = (closedByHour[hour] || 0) + 1;
    });

    console.log('\nClosed slots by UTC hour:');
    Object.keys(closedByHour).sort((a,b) => parseInt(a) - parseInt(b)).forEach(h => {
      const istH = (parseInt(h) + 5) % 24; // Rough IST conversion
      const istMin = parseInt(h) === 18 || parseInt(h) === 19 ? 30 : 0;
      console.log(`   ${h.padStart(2,'0')}:00 UTC (≈${istH}:${istMin.toString().padStart(2,'0')} IST): ${closedByHour[h]} slots`);
    });

    console.log('\n✅ Analysis complete\n');
    process.exit(0);

  } catch(err) {
    console.error('❌ Error:', err);
    process.exit(1);
  }
}

checkRuleTimes();
