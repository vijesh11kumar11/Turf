const mongoose = require('mongoose');
const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');

async function investigate() {
  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');
    console.log('✅ Connected to MongoDB\n');

    const targetDate = new Date('2026-02-03T00:00:00.000Z');
    const nextDate = new Date('2026-02-04T00:00:00.000Z');

    // Get all badminton slots for today
    const badmintonSlots = await Slot.find({
      date: { $gte: targetDate, $lt: nextDate },
      sport: 'badminton'
    }).sort({ startTime: 1 }).lean();

    console.log(`📊 Total Badminton Slots: ${badmintonSlots.length}\n`);

    // Analyze by status
    const statusBreakdown = badmintonSlots.reduce((acc, slot) => {
      acc[slot.status] = (acc[slot.status] || 0) + 1;
      return acc;
    }, {});

    console.log('📈 Status breakdown:');
    Object.entries(statusBreakdown).forEach(([status, count]) => {
      console.log(`  ${status}: ${count}`);
    });
    console.log('');

    // Analyze by category
    const categoryBreakdown = badmintonSlots.reduce((acc, slot) => {
      const cat = slot.category || 'none';
      acc[cat] = (acc[cat] || 0) + 1;
      return acc;
    }, {});

    console.log('🏷️  Category breakdown:');
    Object.entries(categoryBreakdown).forEach(([category, count]) => {
      console.log(`  ${category}: ${count}`);
    });
    console.log('');

    // Helper to convert UTC to IST
    const toIST = (utcDate) => {
      const ist = new Date(utcDate.getTime() + (330 * 60 * 1000));
      return ist.toISOString().substring(11, 16);
    };

    // Check closed slots - what times are they at?
    const closedSlots = badmintonSlots.filter(s => s.status === 'closed');
    console.log(`\n🔒 CLOSED SLOTS ANALYSIS (${closedSlots.length} total):`);
    console.log('='
.repeat(80));

    // Group by hour
    const closedByHour = {};
    closedSlots.forEach(slot => {
      const istTime = toIST(slot.startTime);
      const hour = istTime.substring(0, 2);
      if (!closedByHour[hour]) closedByHour[hour] = [];
      closedByHour[hour].push({
        start: toIST(slot.startTime),
        end: toIST(slot.endTime),
        category: slot.category,
        duration: slot.duration,
        unitName: slot.unit?.name || slot.unit
      });
    });

    // Show closed hours in IST order
    const sortedHours = Object.keys(closedByHour).sort();
    sortedHours.forEach(hour => {
      console.log(`\n  IST ${hour}:xx - ${closedByHour[hour].length} closed slots`);
      closedByHour[hour].forEach(slot => {
        console.log(`    ${slot.start}-${slot.end} | Category: ${slot.category} | Duration: ${slot.duration}min`);
      });
    });

    // Show expected vs actual
    console.log('\n\n📌 EXPECTED vs ACTUAL:');
    console.log('='.repeat(80));
    console.log('User clicked: "Morning" category');
    console.log('Expected closed times (IST): 6:00 AM - 11:30 AM');
    console.log('Actual closed times (IST):');
    
    const firstClosed = closedSlots[0];
    const lastClosed = closedSlots[closedSlots.length - 1];
    if (firstClosed && lastClosed) {
      console.log(`  First closed: ${toIST(firstClosed.startTime)}`);
      console.log(`  Last closed:  ${toIST(lastClosed.endTime)}`);
    }

    // Check morning category slots
    console.log('\n\n🌅 MORNING CATEGORY SLOTS:');
    console.log('='.repeat(80));
    const morningSlots = badmintonSlots.filter(s => s.category === 'morning');
    console.log(`Total morning slots: ${morningSlots.length}`);
    
    const morningClosed = morningSlots.filter(s => s.status === 'closed');
    const morningAvailable = morningSlots.filter(s => s.status === 'available');
    
    console.log(`  Closed: ${morningClosed.length}`);
    console.log(`  Available: ${morningAvailable.length}`);

    if (morningClosed.length > 0) {
      console.log('\n  Closed morning slots (IST):');
      morningClosed.slice(0, 10).forEach(slot => {
        console.log(`    ${toIST(slot.startTime)}-${toIST(slot.endTime)} | ${slot.duration}min`);
      });
    }

    // Check offpeak category slots
    console.log('\n\n🌙 OFFPEAK CATEGORY SLOTS:');
    console.log('='.repeat(80));
    const offpeakSlots = badmintonSlots.filter(s => s.category === 'offpeak');
    console.log(`Total offpeak slots: ${offpeakSlots.length}`);
    
    const offpeakClosed = offpeakSlots.filter(s => s.status === 'closed');
    const offpeakAvailable = offpeakSlots.filter(s => s.status === 'available');
    
    console.log(`  Closed: ${offpeakClosed.length}`);
    console.log(`  Available: ${offpeakAvailable.length}`);

    if (offpeakClosed.length > 0) {
      console.log('\n  Closed offpeak slots (IST):');
      offpeakClosed.forEach(slot => {
        console.log(`    ${toIST(slot.startTime)}-${toIST(slot.endTime)} | ${slot.duration}min`);
      });
    }

    // Check the rules
    console.log('\n\n📋 SLOT RULES FOR BADMINTON:');
    console.log('='.repeat(80));
    const badmintonRules = await SlotRule.find({
      sport: 'badminton',
      date: { $gte: targetDate, $lt: nextDate }
    }).populate('unit').lean();

    badmintonRules.forEach((rule, idx) => {
      console.log(`\nRule ${idx + 1}:`);
      console.log(`  Action: ${rule.action}`);
      console.log(`  Category: ${rule.category || 'none'}`);
      console.log(`  Price: ${rule.price || 'N/A'}`);
      console.log(`  Unit: ${rule.unit?.name || rule.unit}`);
      console.log(`  Time ranges:`);
      rule.time_ranges.forEach(range => {
        console.log(`    ${range.start} - ${range.end} (UTC)`);
        // Convert to IST for clarity
        const [startH, startM] = range.start.split(':').map(Number);
        const [endH, endM] = range.end.split(':').map(Number);
        const startMinutes = startH * 60 + startM + 330; // Add IST offset
        const endMinutes = endH * 60 + endM + 330;
        const istStart = `${String(Math.floor(startMinutes / 60) % 24).padStart(2, '0')}:${String(startMinutes % 60).padStart(2, '0')}`;
        const istEnd = `${String(Math.floor(endMinutes / 60) % 24).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;
        console.log(`      → IST: ${istStart} - ${istEnd}`);
      });
    });

    console.log('\n\n🔍 DIAGNOSIS:');
    console.log('='.repeat(80));
    
    // Check if wrong category slots are closed
    const wronglyClosed = [];
    badmintonSlots.forEach(slot => {
      const istStart = toIST(slot.startTime);
      const hour = parseInt(istStart.substring(0, 2));
      const minute = parseInt(istStart.substring(3, 5));
      const totalMinutes = hour * 60 + minute;
      
      // Morning should be 6:00-11:59 AM (360-719 minutes)
      const isMorningTime = totalMinutes >= 360 && totalMinutes < 720;
      const isMorningCategory = slot.category === 'morning';
      const isClosed = slot.status === 'closed';
      
      if (isClosed && !isMorningTime) {
        wronglyClosed.push({
          time: `${istStart}-${toIST(slot.endTime)}`,
          category: slot.category,
          expectedCategory: totalMinutes >= 60 && totalMinutes < 360 ? 'offpeak' : 
                           totalMinutes >= 360 && totalMinutes < 720 ? 'morning' :
                           totalMinutes >= 720 && totalMinutes < 1080 ? 'afternoon' : 'evening'
        });
      }
    });

    if (wronglyClosed.length > 0) {
      console.log(`\n❌ FOUND ${wronglyClosed.length} WRONGLY CLOSED SLOTS:`);
      wronglyClosed.forEach(slot => {
        console.log(`  IST ${slot.time} | Category: ${slot.category} | Expected: ${slot.expectedCategory}`);
      });
    } else {
      console.log('\n✅ All closed slots match their category time ranges');
    }

  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await mongoose.disconnect();
  }
}

investigate();
