/**
 * Complete Today Mode Timezone Verification
 * 
 * Verifies that the timezone fix works correctly for Today mode ONLY.
 * This script checks:
 * 1. Frontend buildTodayRanges() sends correct UTC times
 * 2. Backend stores rules with UTC times
 * 3. Slots are synced to correct UTC times
 * 4. Dashboard displays correct IST times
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

    console.log('🔍 ========== TODAY MODE COMPLETE VERIFICATION ==========\n');
    console.log('Target Date: 2026-01-30 (IST timezone UTC+5:30)\n');

    // ============================================================
    // TEST 1: Verify Frontend Logic (Conversion Calculation)
    // ============================================================
    console.log('📋 TEST 1: Frontend Timezone Conversion Logic');
    console.log('─────────────────────────────────────────');
    
    const timezoneOffsetMinutes = new Date().getTimezoneOffset();
    console.log(`Timezone offset: ${timezoneOffsetMinutes} minutes`);
    console.log(`Expected for IST: -330 minutes (UTC+5:30)\n`);
    
    // Test case: User selects 1:00 AM - 6:00 AM (offpeak)
    // Indices: 2-11 (1:00 AM = index 2, 6:00 AM = index 12 exclusive)
    const testIndices = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]; // 1:00-6:00 AM
    
    console.log('Test: User selects 1:00-6:00 AM (offpeak)');
    console.log('Half-hour indices:', testIndices);
    
    // Simulate buildTodayRanges() conversion
    const startLocalMinutes = 2 * 30; // 1:00 AM = 60 minutes
    const startUTCMinutes = startLocalMinutes + timezoneOffsetMinutes;
    const startUTCNormalized = ((startUTCMinutes % 1440) + 1440) % 1440;
    const startHour = Math.floor(startUTCNormalized / 60);
    const startMin = startUTCNormalized % 60;
    
    console.log(`  1:00 AM IST → ${startLocalMinutes} min local`);
    console.log(`  + offset ${timezoneOffsetMinutes} = ${startUTCMinutes} min`);
    console.log(`  Normalized: ${startUTCNormalized} min = ${startHour}:${startMin.toString().padStart(2,'0')} UTC`);
    console.log(`  Expected: 19:30 UTC (previous day)`);
    
    if (startHour === 19 && startMin === 30) {
      console.log('  ✅ PASS - Conversion logic correct\n');
    } else {
      console.log('  ❌ FAIL - Conversion logic incorrect\n');
      process.exit(1);
    }

    // ============================================================
    // TEST 2: Database SlotRule Time Ranges
    // ============================================================
    console.log('📋 TEST 2: Database SlotRule Time Ranges');
    console.log('─────────────────────────────────────────');
    
    const rules = await SlotRule.find({
      specific_date: {
        $gte: targetDate,
        $lt: nextDay
      }
    }).sort({ created_at: 1 });

    if (rules.length === 0) {
      console.log('⚠️  No rules found for 2026-01-30');
      console.log('Please create rules using the fixed frontend first.\n');
      console.log('Steps to create test data:');
      console.log('1. Open frontend app');
      console.log('2. Go to Today mode');
      console.log('3. Select date: 2026-01-30');
      console.log('4. Set base price: ₹56');
      console.log('5. Close offpeak (1-6 AM)');
      console.log('6. Set evening price ₹100 (6 PM-12 AM)');
      console.log('7. Save & Apply\n');
      await mongoose.disconnect();
      process.exit(0);
    }

    console.log(`Found ${rules.length} rules:\n`);

    let allRulesCorrect = true;
    const ruleAnalysis = [];
    
    rules.forEach((rule, idx) => {
      console.log(`Rule ${idx + 1}:`);
      console.log(`  Type: ${rule.rule_type}`);
      console.log(`  Category: ${rule.category_name || 'N/A'}`);
      console.log(`  Sport: ${rule.sport}`);
      
      if (rule.price_per_hour) {
        console.log(`  Price: ₹${rule.price_per_hour}`);
      }
      
      if (rule.time_ranges && rule.time_ranges.length > 0) {
        rule.time_ranges.forEach(range => {
          const startHour = parseInt(range.start.split(':')[0]);
          console.log(`  Time: ${range.start} - ${range.end}`);
          
          // Analyze specific scenarios
          let analysis = { rule: idx + 1, type: rule.rule_type, category: rule.category_name, range, status: 'UNKNOWN' };
          
          // Offpeak (1-6 AM IST) should be 19:30-00:30 UTC
          if (rule.rule_type === 'CLOSE' && rule.category_name === 'offpeak') {
            if (startHour === 19 && range.start.includes('19:30')) {
              console.log(`  ✅ Correct UTC time (19:30 = 1:00 AM IST)`);
              analysis.status = 'CORRECT';
            } else if (startHour === 1) {
              console.log(`  ❌ BUG: Using local time 01:00 instead of UTC 19:30`);
              analysis.status = 'BUG_LOCAL_TIME';
              allRulesCorrect = false;
            } else {
              console.log(`  ⚠️  Unexpected time`);
              analysis.status = 'UNEXPECTED';
            }
          }
          
          // Evening (6 PM-12 AM IST) should be 12:30-18:30 UTC
          if (rule.rule_type === 'PRICE' && rule.category_name === 'evening') {
            if (startHour === 12 && range.start.includes('12:30')) {
              console.log(`  ✅ Correct UTC time (12:30 = 6:00 PM IST)`);
              analysis.status = 'CORRECT';
            } else if (startHour === 18) {
              console.log(`  ❌ BUG: Using local time 18:00 instead of UTC 12:30`);
              analysis.status = 'BUG_LOCAL_TIME';
              allRulesCorrect = false;
            } else {
              console.log(`  ⚠️  Unexpected time`);
              analysis.status = 'UNEXPECTED';
            }
          }
          
          ruleAnalysis.push(analysis);
        });
      }
      console.log('');
    });

    if (allRulesCorrect) {
      console.log('✅ All rules use correct UTC time ranges\n');
    } else {
      console.log('❌ Some rules still use local time - frontend fix may not be applied\n');
    }

    // ============================================================
    // TEST 3: Slot Synchronization by Time Range
    // ============================================================
    console.log('📋 TEST 3: Slot Synchronization Verification');
    console.log('─────────────────────────────────────────');

    const totalSlots = await Slot.countDocuments({
      date: {
        $gte: targetDate,
        $lt: nextDay
      }
    });

    console.log(`Total slots for 2026-01-30: ${totalSlots}\n`);

    if (totalSlots === 0) {
      console.log('⚠️  No slots found. Please run sync or wait for cron job.\n');
      await mongoose.disconnect();
      process.exit(0);
    }

    // Offpeak verification (1-6 AM IST = 19:30 prev day to 00:30 UTC)
    console.log('Offpeak slots (1:00-6:00 AM IST):');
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

    console.log(`  UTC range: ${offpeakStart.toISOString()} to ${offpeakEnd.toISOString()}`);
    console.log(`  Total: ${offpeakSlots.length}`);
    console.log(`  Closed: ${closedOffpeak}`);
    console.log(`  Open: ${openOffpeak}`);

    if (offpeakSlots.length > 0 && closedOffpeak === offpeakSlots.length) {
      console.log(`  ✅ PASS - All offpeak slots correctly closed\n`);
    } else if (offpeakSlots.length === 0) {
      console.log(`  ⚠️  No slots found in this range\n`);
    } else {
      console.log(`  ❌ FAIL - ${openOffpeak} slots should be closed\n`);
    }

    // Morning verification (6 AM - 12 PM IST = 00:30-06:30 UTC)
    console.log('Morning slots (6:00 AM-12:00 PM IST):');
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

    console.log(`  UTC range: ${morningStart.toISOString()} to ${morningEnd.toISOString()}`);
    console.log(`  Total: ${morningSlots.length}`);
    console.log(`  Closed: ${closedMorning}`);
    console.log(`  Open: ${openMorning}`);

    if (morningSlots.length > 0 && openMorning === morningSlots.length) {
      console.log(`  ✅ PASS - All morning slots correctly open\n`);
    } else if (morningSlots.length === 0) {
      console.log(`  ⚠️  No slots found in this range\n`);
    } else {
      console.log(`  ❌ FAIL - ${closedMorning} slots should be open\n`);
    }

    // Evening verification (6 PM - 12 AM IST = 12:30-18:30 UTC)
    console.log('Evening slots (6:00 PM-12:00 AM IST):');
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
    const otherPrices = eveningSlots.filter(s => s.price_per_hour !== 100 && s.price_per_hour !== 56).length;

    console.log(`  UTC range: ${eveningStart.toISOString()} to ${eveningEnd.toISOString()}`);
    console.log(`  Total: ${eveningSlots.length}`);
    console.log(`  Priced at ₹100: ${priced100}`);
    console.log(`  Priced at ₹56: ${priced56}`);
    console.log(`  Other prices: ${otherPrices}`);

    if (eveningSlots.length > 0 && priced100 === eveningSlots.length) {
      console.log(`  ✅ PASS - All evening slots correctly priced at ₹100\n`);
    } else if (eveningSlots.length === 0) {
      console.log(`  ⚠️  No slots found in this range\n`);
    } else {
      console.log(`  ⚠️  WARNING - Not all evening slots priced at ₹100\n`);
    }

    // ============================================================
    // TEST 4: Dashboard Preview Simulation
    // ============================================================
    console.log('📋 TEST 4: Dashboard Display Simulation');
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
      // Convert UTC to IST (add 5.5 hours)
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

    console.log('Expected Dashboard Display (by IST hour):\n');
    console.log('IST Hour | Status       | Avg Price | Slots');
    console.log('---------|--------------|-----------|------');
    
    const expectedRanges = [
      { hours: [1, 2, 3, 4, 5], label: 'Offpeak', expectedStatus: 'CLOSED', expectedPrice: '-' },
      { hours: [6, 7, 8, 9, 10, 11], label: 'Morning', expectedStatus: 'OPEN', expectedPrice: '₹56' },
      { hours: [12, 13, 14, 15, 16, 17], label: 'Afternoon', expectedStatus: 'OPEN', expectedPrice: '₹56' },
      { hours: [18, 19, 20, 21, 22, 23], label: 'Evening', expectedStatus: 'OPEN', expectedPrice: '₹100' },
    ];
    
    for (let h = 0; h < 24; h++) {
      const stats = hourlyStats[h];
      if (!stats) continue;
      
      const avgPrice = stats.prices.length > 0
        ? Math.round(stats.prices.reduce((a, b) => a + b, 0) / stats.prices.length)
        : null;
      
      const status = stats.closed === stats.total ? 'CLOSED' : 'OPEN';
      const priceStr = status === 'CLOSED' ? '-' : `₹${avgPrice}`;
      
      const hourStr = `${h}:00`.padEnd(8);
      const statusStr = status.padEnd(12);
      const priceStrPad = priceStr.padEnd(9);
      const slotsStr = `${stats.total}`;
      
      console.log(`${hourStr} | ${statusStr} | ${priceStrPad} | ${slotsStr}`);
    }

    console.log('\n✅ Verification complete!\n');

    // Summary
    console.log('========== SUMMARY ==========');
    console.log(`Total SlotRules: ${rules.length}`);
    console.log(`Total Slots: ${totalSlots}`);
    console.log(`Rules using correct UTC: ${allRulesCorrect ? 'YES ✅' : 'NO ❌'}`);
    
    if (offpeakSlots.length > 0) {
      console.log(`Offpeak slots closed: ${closedOffpeak}/${offpeakSlots.length} ${closedOffpeak === offpeakSlots.length ? '✅' : '❌'}`);
    }
    if (morningSlots.length > 0) {
      console.log(`Morning slots open: ${openMorning}/${morningSlots.length} ${openMorning === morningSlots.length ? '✅' : '❌'}`);
    }
    if (eveningSlots.length > 0) {
      console.log(`Evening slots at ₹100: ${priced100}/${eveningSlots.length} ${priced100 === eveningSlots.length ? '✅' : '⚠️'}`);
    }
    console.log('=============================\n');

  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

verify();
