/**
 * Comprehensive verification script for timezone fix
 * Tests the complete flow from frontend time selection to backend slot updates
 */

const mongoose = require('mongoose');
const SlotRule = require('../models/SlotRule');
const Slot = require('../models/Slot');

async function verifyFix() {
  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');
    console.log('\n🔍 ========== TIMEZONE FIX VERIFICATION ==========\n');

    const testDate = '2026-01-30';
    
    // Test 1: Verify time range conversion logic
    console.log('📋 TEST 1: Time Range Conversion Logic');
    console.log('─────────────────────────────────────────');
    
    // Simulate frontend logic (India timezone UTC+5:30)
    const timezoneOffsetMinutes = new Date().getTimezoneOffset(); // Should be -330 for IST
    console.log(`Current timezone offset: ${timezoneOffsetMinutes} minutes`);
    console.log(`Expected for IST: -330 minutes (UTC+5:30)`);
    
    // Test case: User selects 1-6 AM IST (offpeak)
    // Indices 2-11 represent 1:00-6:00 AM (half-hour segments)
    const offpeakIndices = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]; // 1 AM - 6 AM
    
    console.log('\n🎯 Test: User selects 1:00-6:00 AM (offpeak)');
    console.log('   Local indices:', offpeakIndices);
    
    // Convert first segment (index 2 = 1:00 AM local)
    const firstSegmentLocalMinutes = offpeakIndices[0] * 30; // 60 minutes = 1:00 AM
    const firstSegmentUTCMinutes = firstSegmentLocalMinutes + timezoneOffsetMinutes; // 60 + (-330) = -270
    const normalizedUTC = ((firstSegmentUTCMinutes % (24 * 60)) + (24 * 60)) % (24 * 60); // (-270 + 1440) % 1440 = 1170
    
    const utcHour = Math.floor(normalizedUTC / 60);
    const utcMin = normalizedUTC % 60;
    
    console.log(`   1:00 AM local → ${utcHour}:${utcMin.toString().padStart(2,'0')} UTC`);
    console.log(`   Expected: 19:30 UTC (previous day)`);
    console.log(`   Match: ${utcHour === 19 && utcMin === 30 ? '✅ PASS' : '❌ FAIL'}`);

    // Test 2: Check database rules
    console.log('\n\n📋 TEST 2: Database SlotRule Time Ranges');
    console.log('─────────────────────────────────────────');
    
    const rules = await SlotRule.find({
      date_start: { $lte: new Date(`${testDate}T23:59:59Z`) },
      date_end: { $gte: new Date(`${testDate}T00:00:00Z`) },
      action: 'CLOSE',
      'metadata.category': 'offpeak'
    }).sort({ created_at: -1 }).limit(2);

    if (rules.length > 0) {
      console.log(`Found ${rules.length} CLOSE offpeak rules`);
      rules.forEach((rule, i) => {
        console.log(`\n   Rule ${i+1}:`);
        rule.time_ranges.forEach(tr => {
          console.log(`      ${tr.start} - ${tr.end}`);
          
          const [sh, sm] = tr.start.split(':').map(Number);
          
          // If correctly converted to UTC, should be 19:30-00:30
          if (sh === 19 && sm === 30) {
            console.log(`      ✅ CORRECT: 19:30 UTC = 1:00 AM IST (next day)`);
          } else if (sh === 1 && sm === 0) {
            console.log(`      ❌ BUG: 01:00 stored as-is (should be 19:30 UTC)`);
          } else {
            console.log(`      ⚠️  Unexpected value: ${sh}:${sm}`);
          }
        });
      });
    } else {
      console.log('⚠️  No offpeak CLOSE rules found');
    }

    // Test 3: Verify slots are closed at correct times
    console.log('\n\n📋 TEST 3: Actual Slot Status by Time');
    console.log('─────────────────────────────────────────');
    
    // Check slots that SHOULD be closed (1-6 AM IST = 19:30 UTC prev day - 00:30 UTC)
    const shouldBeClosedQuery = {
      date: { 
        $gte: new Date(`${testDate}T00:00:00Z`),
        $lt: new Date('2026-01-31T00:00:00Z')
      },
      $or: [
        // Previous day 19:30 - 23:59 UTC (which wraps to next day in date field due to IST)
        {
          startTime: {
            $gte: new Date('2026-01-29T19:30:00Z'),
            $lt: new Date('2026-01-30T00:00:00Z')
          }
        },
        // Current day 00:00 - 00:30 UTC
        {
          startTime: {
            $gte: new Date(`${testDate}T00:00:00Z`),
            $lt: new Date(`${testDate}T00:30:00Z`)
          }
        }
      ]
    };
    
    const slotsInOffpeakRange = await Slot.find(shouldBeClosedQuery).sort({ startTime: 1 });
    
    console.log(`\nSlots in offpeak time range (19:30 prev - 00:30 UTC):`);
    console.log(`Total slots: ${slotsInOffpeakRange.length}`);
    
    const closedCount = slotsInOffpeakRange.filter(s => s.status === 'closed').length;
    const openCount = slotsInOffpeakRange.filter(s => s.status === 'available' || s.status === 'open').length;
    
    console.log(`   Closed: ${closedCount}`);
    console.log(`   Open/Available: ${openCount}`);
    console.log(`   Result: ${closedCount > 0 && openCount === 0 ? '✅ PASS - All offpeak slots closed' : '❌ FAIL - Some offpeak slots not closed'}`);

    // Show sample slots
    if (slotsInOffpeakRange.length > 0) {
      console.log('\n   Sample slots (first 5):');
      slotsInOffpeakRange.slice(0, 5).forEach(s => {
        const localTime = new Date(s.startTime.getTime() + 330 * 60 * 1000);
        console.log(`      ${s.startTime.toISOString()} (${localTime.getHours()}:${localTime.getMinutes().toString().padStart(2,'0')} IST) - ${s.status}`);
      });
    }

    // Test 4: Check that morning slots (6 AM - 12 PM IST) are NOT closed
    console.log('\n\n📋 TEST 4: Morning Slots (Should be OPEN)');
    console.log('─────────────────────────────────────────');
    
    const morningSlotsQuery = {
      date: { 
        $gte: new Date(`${testDate}T00:00:00Z`),
        $lt: new Date('2026-01-31T00:00:00Z')
      },
      startTime: {
        $gte: new Date(`${testDate}T00:30:00Z`), // 6 AM IST
        $lt: new Date(`${testDate}T06:30:00Z`)   // 12 PM IST
      }
    };
    
    const morningSlots = await Slot.find(morningSlotsQuery);
    const morningClosed = morningSlots.filter(s => s.status === 'closed').length;
    const morningOpen = morningSlots.filter(s => s.status === 'available').length;
    
    console.log(`Morning slots (6 AM - 12 PM IST):`);
    console.log(`   Total: ${morningSlots.length}`);
    console.log(`   Open/Available: ${morningOpen}`);
    console.log(`   Closed: ${morningClosed}`);
    console.log(`   Result: ${morningOpen > 0 && morningClosed === 0 ? '✅ PASS - Morning slots are open' : '⚠️  WARNING - Some morning slots closed'}`);

    // Test 5: Evening pricing verification
    console.log('\n\n📋 TEST 5: Evening Pricing (6 PM - 12 AM IST = 12:30-18:30 UTC)');
    console.log('─────────────────────────────────────────');
    
    const eveningSlotsQuery = {
      date: { 
        $gte: new Date(`${testDate}T00:00:00Z`),
        $lt: new Date('2026-01-31T00:00:00Z')
      },
      startTime: {
        $gte: new Date(`${testDate}T12:30:00Z`), // 6 PM IST
        $lt: new Date(`${testDate}T18:30:00Z`)   // 12 AM IST next day
      },
      status: 'available'
    };
    
    const eveningSlots = await Slot.find(eveningSlotsQuery);
    const priced100 = eveningSlots.filter(s => s.price === 100).length;
    const priced56 = eveningSlots.filter(s => s.price === 56).length;
    const other = eveningSlots.length - priced100 - priced56;
    
    console.log(`Evening slots (6 PM - 12 AM IST):`);
    console.log(`   Total: ${eveningSlots.length}`);
    console.log(`   Priced at ₹100: ${priced100}`);
    console.log(`   Priced at ₹56: ${priced56}`);
    console.log(`   Other prices: ${other}`);
    console.log(`   Result: ${priced100 > 0 ? '✅ PASS - Evening slots have ₹100 price' : '❌ FAIL - Evening pricing not applied'}`);

    // Final Summary
    console.log('\n\n📊 ========== VERIFICATION SUMMARY ==========');
    
    const tests = [
      { name: 'Time conversion logic', pass: utcHour === 19 && utcMin === 30 },
      { name: 'SlotRule time ranges', pass: rules.length > 0 && rules[0].time_ranges[0].start === '19:30' },
      { name: 'Offpeak slots closed', pass: closedCount > 0 && openCount === 0 },
      { name: 'Morning slots open', pass: morningOpen > 0 && morningClosed === 0 },
      { name: 'Evening pricing', pass: priced100 > 0 }
    ];
    
    const passed = tests.filter(t => t.pass).length;
    const failed = tests.filter(t => !t.pass).length;
    
    console.log(`\nTests passed: ${passed}/${tests.length}`);
    console.log(`Tests failed: ${failed}/${tests.length}`);
    
    tests.forEach(t => {
      console.log(`   ${t.pass ? '✅' : '❌'} ${t.name}`);
    });
    
    if (passed === tests.length) {
      console.log('\n🎉 ALL TESTS PASSED - Timezone fix working correctly!\n');
    } else {
      console.log('\n⚠️  SOME TESTS FAILED - Fix may need adjustment\n');
    }
    
    process.exit(passed === tests.length ? 0 : 1);

  } catch(err) {
    console.error('❌ Error:', err);
    console.error(err.stack);
    process.exit(1);
  }
}

verifyFix();
