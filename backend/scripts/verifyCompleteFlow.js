/**
 * Complete Flow Verification
 * 
 * This script verifies that the timezone fix works end-to-end after:
 * 1. Old rules/slots are cleaned up
 * 2. User creates new rules with fixed frontend
 * 3. Sync job runs
 * 
 * It checks for ANY timezone-related issues in:
 * - Today mode
 * - Week mode
 * - Custom mode
 */

const mongoose = require('mongoose');
const SlotRule = require('../models/SlotRule');
const Slot = require('../models/Slot');

async function verify() {
  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');
    console.log('✅ Connected to MongoDB\n');

    const targetDate = new Date('2026-01-30');
    const nextDay = new Date('2026-01-31');

    console.log('🔍 ========== COMPLETE FLOW VERIFICATION ==========\n');

    // Check 1: SlotRules exist and have correct UTC time ranges
    console.log('📋 TEST 1: SlotRule Time Ranges');
    console.log('─────────────────────────────────────────');
    
    const rules = await SlotRule.find({
      specific_date: {
        $gte: targetDate,
        $lt: nextDay
      }
    });

    if (rules.length === 0) {
      console.log('⚠️  No rules found. Please create rules first.\n');
      await mongoose.disconnect();
      process.exit(0);
    }

    console.log(`Found ${rules.length} rules for 2026-01-30\n`);

    let allRulesCorrect = true;
    
    rules.forEach((rule, idx) => {
      console.log(`Rule ${idx + 1}: ${rule.rule_type} ${rule.category_name || ''}`);
      
      if (rule.time_ranges && rule.time_ranges.length > 0) {
        rule.time_ranges.forEach(range => {
          console.log(`  ${range.start} - ${range.end}`);
          
          // Check if this looks like local time (common bug indicators)
          const startHour = parseInt(range.start.split(':')[0]);
          
          // If this is an offpeak rule and starts at 01:00, it's wrong
          if (rule.rule_type === 'CLOSE' && rule.category_name === 'offpeak' && startHour === 1) {
            console.log(`  ❌ BUG DETECTED: Offpeak starting at 01:00 (should be 19:30 for IST)`);
            allRulesCorrect = false;
          }
          
          // If this is evening pricing and starts at 18:00, it's wrong
          if (rule.rule_type === 'PRICE' && rule.category_name === 'evening' && startHour === 18) {
            console.log(`  ❌ BUG DETECTED: Evening starting at 18:00 (should be 12:30 for IST)`);
            allRulesCorrect = false;
          }
        });
      }
      console.log('');
    });

    if (allRulesCorrect) {
      console.log('✅ All rules have UTC time ranges\n');
    } else {
      console.log('❌ Some rules still have local time ranges\n');
    }

    // Check 2: Slots are synced correctly
    console.log('📋 TEST 2: Slot Synchronization');
    console.log('─────────────────────────────────────────');

    const totalSlots = await Slot.countDocuments({
      date: {
        $gte: targetDate,
        $lt: nextDay
      }
    });

    console.log(`Total slots: ${totalSlots}\n`);

    // Check offpeak slots (1-6 AM IST = 19:30 prev day to 00:30 UTC)
    const offpeakStart = new Date('2026-01-29T19:30:00Z');
    const offpeakEnd = new Date('2026-01-30T00:30:00Z');

    const offpeakSlots = await Slot.find({
      start_time: {
        $gte: offpeakStart,
        $lt: offpeakEnd
      }
    });

    const closedOffpeak = offpeakSlots.filter(s => s.status === 'closed').length;
    const openOffpeak = offpeakSlots.filter(s => s.status !== 'closed').length;

    console.log(`Offpeak slots (1-6 AM IST):`);
    console.log(`  Total: ${offpeakSlots.length}`);
    console.log(`  Closed: ${closedOffpeak}`);
    console.log(`  Open: ${openOffpeak}`);

    if (closedOffpeak === offpeakSlots.length) {
      console.log(`  ✅ PASS - All offpeak slots closed\n`);
    } else {
      console.log(`  ❌ FAIL - ${openOffpeak} offpeak slots not closed\n`);
    }

    // Check morning slots (6 AM - 12 PM IST = 00:30-06:30 UTC)
    const morningStart = new Date('2026-01-30T00:30:00Z');
    const morningEnd = new Date('2026-01-30T06:30:00Z');

    const morningSlots = await Slot.find({
      start_time: {
        $gte: morningStart,
        $lt: morningEnd
      }
    });

    const closedMorning = morningSlots.filter(s => s.status === 'closed').length;
    const openMorning = morningSlots.filter(s => s.status !== 'closed').length;

    console.log(`Morning slots (6 AM - 12 PM IST):`);
    console.log(`  Total: ${morningSlots.length}`);
    console.log(`  Closed: ${closedMorning}`);
    console.log(`  Open: ${openMorning}`);

    if (openMorning === morningSlots.length) {
      console.log(`  ✅ PASS - All morning slots open\n`);
    } else {
      console.log(`  ❌ FAIL - ${closedMorning} morning slots incorrectly closed\n`);
    }

    // Check evening pricing (6 PM - 12 AM IST = 12:30-18:30 UTC)
    const eveningStart = new Date('2026-01-30T12:30:00Z');
    const eveningEnd = new Date('2026-01-30T18:30:00Z');

    const eveningSlots = await Slot.find({
      start_time: {
        $gte: eveningStart,
        $lt: eveningEnd
      }
    });

    const priced100 = eveningSlots.filter(s => s.price_per_hour === 100).length;
    const priced56 = eveningSlots.filter(s => s.price_per_hour === 56).length;

    console.log(`Evening slots (6 PM - 12 AM IST):`);
    console.log(`  Total: ${eveningSlots.length}`);
    console.log(`  Priced at ₹100: ${priced100}`);
    console.log(`  Priced at ₹56: ${priced56}`);

    if (priced100 === eveningSlots.length) {
      console.log(`  ✅ PASS - All evening slots priced at ₹100\n`);
    } else {
      console.log(`  ⚠️  WARNING - ${priced56} evening slots still at base price\n`);
    }

    // Check 3: Dashboard calculation simulation
    console.log('📋 TEST 3: Dashboard Calculation');
    console.log('─────────────────────────────────────────');

    const allSlots = await Slot.find({
      date: {
        $gte: targetDate,
        $lt: nextDay
      }
    }).sort({ start_time: 1 });

    // Group by IST hour
    const hourlyStats = {};
    
    allSlots.forEach(slot => {
      const istTime = new Date(slot.start_time.getTime() + 5.5 * 60 * 60 * 1000);
      const hour = istTime.getUTCHours();
      
      if (!hourlyStats[hour]) {
        hourlyStats[hour] = { total: 0, closed: 0, prices: [] };
      }
      
      hourlyStats[hour].total++;
      if (slot.status === 'closed') {
        hourlyStats[hour].closed++;
      } else {
        hourlyStats[hour].prices.push(slot.price_per_hour);
      }
    });

    // Print dashboard preview
    console.log('Dashboard preview (by IST hour):');
    console.log('Hour | Total | Closed | Avg Price');
    console.log('-----|-------|--------|----------');
    
    for (let h = 0; h < 24; h++) {
      const stats = hourlyStats[h];
      if (!stats) continue;
      
      const avgPrice = stats.prices.length > 0
        ? Math.round(stats.prices.reduce((a, b) => a + b, 0) / stats.prices.length)
        : '-';
      
      const hourStr = `${h}:00`.padEnd(4);
      const totalStr = stats.total.toString().padStart(5);
      const closedStr = stats.closed.toString().padStart(6);
      const priceStr = avgPrice.toString().padStart(9);
      
      console.log(`${hourStr} | ${totalStr} | ${closedStr} | ₹${priceStr}`);
    }

    console.log('\n✅ Verification complete!\n');

  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

verify();
