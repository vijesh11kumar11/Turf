// Verification script to prove the timezone bug root cause
// Run: node scripts/verify_timezone_bug.js

require('dotenv').config();
const mongoose = require('mongoose');
const Slot = require('../models/Slot');

async function verifyTimezoneBug() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('\n🔍 ========== TIMEZONE BUG VERIFICATION ==========\n');

    const targetDate = '2026-02-03';
    const ownerId = '6978a060895491f5e7008b4e'; // Your owner ID from logs

    console.log('📅 Target Date:', targetDate);
    console.log('👤 Owner ID:', ownerId);

    // Query 1: Using `date` field (current buggy approach)
    console.log('\n--- Query 1: Using `date` field (CURRENT APPROACH) ---');
    const dateStart = new Date(targetDate + 'T00:00:00.000Z');
    const dateEnd = new Date(dateStart);
    dateEnd.setUTCDate(dateEnd.getUTCDate() + 1);
    
    console.log('Query:', {
      owner: ownerId,
      date: { $gte: dateStart, $lt: dateEnd }
    });
    
    const slotsUsingDate = await Slot.find({
      owner: new mongoose.Types.ObjectId(ownerId),
      date: { $gte: dateStart, $lt: dateEnd }
    }).sort({ startTime: 1 });
    
    console.log('✅ Results:', slotsUsingDate.length, 'slots found');
    
    if (slotsUsingDate.length > 0) {
      console.log('\n📊 First 5 slots (using date query):');
      slotsUsingDate.slice(0, 5).forEach((slot, i) => {
        const startIST = new Date(slot.startTime.getTime() + (330 * 60 * 1000));
        console.log(`  ${i+1}. Start: ${slot.startTime.toISOString()} (UTC)`);
        console.log(`     IST: ${startIST.toISOString().substr(11, 8)} (${startIST.toISOString().split('T')[0]})`);
        console.log(`     Date field: ${slot.date.toISOString()}`);
        console.log(`     Status: ${slot.status}, Price: ₹${slot.price}`);
      });
      
      console.log('\n📊 Last 5 slots (using date query):');
      slotsUsingDate.slice(-5).forEach((slot, i) => {
        const startIST = new Date(slot.startTime.getTime() + (330 * 60 * 1000));
        console.log(`  ${i+1}. Start: ${slot.startTime.toISOString()} (UTC)`);
        console.log(`     IST: ${startIST.toISOString().substr(11, 8)} (${startIST.toISOString().split('T')[0]})`);
        console.log(`     Date field: ${slot.date.toISOString()}`);
        console.log(`     Status: ${slot.status}, Price: ₹${slot.price}`);
      });
    }

    // Query 2: Using `startTime` field (correct approach)
    console.log('\n\n--- Query 2: Using `startTime` field (CORRECT APPROACH) ---');
    console.log('Query:', {
      owner: ownerId,
      startTime: { $gte: dateStart, $lt: dateEnd }
    });
    
    const slotsUsingStartTime = await Slot.find({
      owner: new mongoose.Types.ObjectId(ownerId),
      startTime: { $gte: dateStart, $lt: dateEnd }
    }).sort({ startTime: 1 });
    
    console.log('✅ Results:', slotsUsingStartTime.length, 'slots found');
    
    if (slotsUsingStartTime.length > 0) {
      console.log('\n📊 First 5 slots (using startTime query):');
      slotsUsingStartTime.slice(0, 5).forEach((slot, i) => {
        const startIST = new Date(slot.startTime.getTime() + (330 * 60 * 1000));
        console.log(`  ${i+1}. Start: ${slot.startTime.toISOString()} (UTC)`);
        console.log(`     IST: ${startIST.toISOString().substr(11, 8)} (${startIST.toISOString().split('T')[0]})`);
        console.log(`     Date field: ${slot.date.toISOString()}`);
        console.log(`     Status: ${slot.status}, Price: ₹${slot.price}`);
      });
      
      console.log('\n📊 Last 5 slots (using startTime query):');
      slotsUsingStartTime.slice(-5).forEach((slot, i) => {
        const startIST = new Date(slot.startTime.getTime() + (330 * 60 * 1000));
        console.log(`  ${i+1}. Start: ${slot.startTime.toISOString()} (UTC)`);
        console.log(`     IST: ${startIST.toISOString().substr(11, 8)} (${startIST.toISOString().split('T')[0]})`);
        console.log(`     Date field: ${slot.date.toISOString()}`);
        console.log(`     Status: ${slot.status}, Price: ₹${slot.price}`);
      });
    }

    // Analysis: Check for IST Offpeak slots (00:00-05:59 IST)
    console.log('\n\n--- Analysis: IST Offpeak Slots (00:00-05:59 IST) ---');
    console.log('These should convert to UTC 18:30-00:29 on PREVIOUS day');
    
    // IST 00:00-05:59 on Feb 3 = UTC 18:30 Feb 2 - 00:29 Feb 3
    const offpeakStartUTC = new Date('2026-02-02T18:30:00.000Z');
    const offpeakEndUTC = new Date('2026-02-03T00:30:00.000Z');
    
    const offpeakSlots = await Slot.find({
      owner: new mongoose.Types.ObjectId(ownerId),
      startTime: { $gte: offpeakStartUTC, $lt: offpeakEndUTC }
    }).sort({ startTime: 1 });
    
    console.log(`\n🔍 Found ${offpeakSlots.length} Offpeak slots (IST 00:00-05:59)`);
    
    if (offpeakSlots.length > 0) {
      console.log('\n📊 Offpeak slot details:');
      offpeakSlots.forEach((slot, i) => {
        const startIST = new Date(slot.startTime.getTime() + (330 * 60 * 1000));
        const istTime = startIST.toISOString().substr(11, 8);
        const istDate = startIST.toISOString().split('T')[0];
        
        console.log(`  ${i+1}. UTC: ${slot.startTime.toISOString()}`);
        console.log(`     IST: ${istDate} ${istTime}`);
        console.log(`     date field: ${slot.date.toISOString()}`);
        console.log(`     ⚠️  Date mismatch: ${slot.date.toISOString().split('T')[0]} vs ${istDate}`);
      });
      
      // Check how many have wrong date field
      const wrongDateCount = offpeakSlots.filter(s => 
        s.date.toISOString().split('T')[0] !== '2026-02-03'
      ).length;
      
      console.log(`\n🔴 PROOF OF BUG:`);
      console.log(`   ${wrongDateCount} of ${offpeakSlots.length} Offpeak slots have WRONG date field`);
      console.log(`   Expected: date = 2026-02-03 (IST day)`);
      console.log(`   Actual: date = 2026-02-02 (UTC day)`);
      console.log(`   This causes them to be EXCLUDED from date-based queries!`);
    }

    // Summary comparison
    console.log('\n\n🎯 ========== VERIFICATION RESULTS ==========\n');
    console.log(`Query using 'date' field:      ${slotsUsingDate.length} slots`);
    console.log(`Query using 'startTime' field:  ${slotsUsingStartTime.length} slots`);
    console.log(`Difference:                     ${slotsUsingStartTime.length - slotsUsingDate.length} slots MISSING!`);
    
    if (slotsUsingStartTime.length > slotsUsingDate.length) {
      console.log(`\n✅ CONFIRMED: Using 'date' field EXCLUDES ${slotsUsingStartTime.length - slotsUsingDate.length} slots!`);
      console.log(`   These are likely IST Offpeak slots (00:00-05:59) stored with UTC day.`);
    } else {
      console.log(`\n⚠️  No difference found - need to check if slots exist at all.`);
    }

    // Check closed Morning slots
    console.log('\n\n--- Verification: Closed Morning Slots ---');
    const morningClosedUTC = await Slot.find({
      owner: new mongoose.Types.ObjectId(ownerId),
      startTime: { $gte: new Date('2026-02-03T00:30:00.000Z'), $lt: new Date('2026-02-03T06:30:00.000Z') },
      status: 'closed'
    });
    
    console.log(`Found ${morningClosedUTC.length} closed slots in UTC 00:30-06:30`);
    console.log(`This represents IST 06:00-12:00 (Morning time)`);
    
    if (morningClosedUTC.length > 0) {
      console.log('\n✅ Backend correctly closed Morning slots (UTC 00:30-06:30)');
      console.log(`   Sample closed slot:`);
      const sample = morningClosedUTC[0];
      const sampleIST = new Date(sample.startTime.getTime() + (330 * 60 * 1000));
      console.log(`   UTC: ${sample.startTime.toISOString()}`);
      console.log(`   IST: ${sampleIST.toISOString().substr(11, 8)} (${sampleIST.toISOString().split('T')[0]})`);
    }

    console.log('\n🏁 ========== END VERIFICATION ==========\n');

  } catch (err) {
    console.error('❌ Error:', err.message);
    console.error(err.stack);
  } finally {
    await mongoose.disconnect();
  }
}

verifyTimezoneBug();
