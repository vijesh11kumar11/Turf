/**
 * Test Timezone Fix for Basketball Offpeak Bug
 * 
 * This script verifies the UTC-to-IST conversion fix in CreateSlotsScreen.tsx
 * by simulating the exact user workflow that caused the bug.
 * 
 * Expected behavior after fix:
 * 1. Set base ₹23 for basketball → saves correct full-day PRICE rules
 * 2. Close offpeak 1-6 AM → saves CLOSE for UTC 19:30-00:30 (IST 1:00-6:00)
 *    AND reconstructs PRICE for remaining hours without corruption
 */

const mongoose = require('mongoose');
require('dotenv').config();

const SlotRule = require('../models/SlotRule');
const LayoutUnit = require('../models/LayoutUnit');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/football-turf-db';
const IST_OFFSET = -330; // UTC+5:30 in minutes

async function connect() {
  await mongoose.connect(MONGODB_URI);
  console.log('✅ Connected to MongoDB\n');
}

async function disconnect() {
  await mongoose.disconnect();
  console.log('\n✅ Disconnected from MongoDB');
}

// Helper: Convert IST time to UTC time for database validation
function istToUtc(istHour, istMin) {
  const istMinutes = istHour * 60 + istMin;
  const utcMinutes = istMinutes - IST_OFFSET;
  const normalized = ((utcMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// Helper: Convert UTC time string to IST time string
function utcToIst(utcTime) {
  const [h, m] = utcTime.split(':').map(Number);
  const utcMinutes = h * 60 + m;
  const istMinutes = utcMinutes + Math.abs(IST_OFFSET);
  const normalized = ((istMinutes % 1440) + 1440) % 1440;
  const hh = Math.floor(normalized / 60);
  const mm = normalized % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

async function testTimezoneFix() {
  console.log('🔍 ========== TIMEZONE FIX VALIDATION ==========\n');
  
  const todayISO = new Date().toISOString().slice(0, 10);
  const sport = 'basketball';
  
  // Step 1: Find basketball courts
  console.log('📍 Step 1: Finding basketball courts...');
  const basketballUnits = await LayoutUnit.find({
    'metadata.sport': sport
  });
  
  if (basketballUnits.length === 0) {
    console.log('❌ No basketball courts found. Please create layout units first.');
    return;
  }
  
  console.log(`✅ Found ${basketballUnits.length} basketball courts:`);
  basketballUnits.forEach(u => console.log(`   - ${u.name} (${u._id})`));
  
  // Step 2: Query today's rules for basketball
  console.log('\n📍 Step 2: Querying today\'s basketball rules...');
  const rules = await SlotRule.find({
    'metadata.sport': sport,
    date_start: { $lte: new Date(todayISO) },
    date_end: { $gte: new Date(todayISO) }
  }).sort({ action: 1, createdAt: 1 });
  
  if (rules.length === 0) {
    console.log('⚠️  No basketball rules found for today.');
    console.log('💡 Please:');
    console.log('   1. Restart frontend with fixed code');
    console.log('   2. Go to Create Slots screen');
    console.log('   3. Select Basketball');
    console.log('   4. Click "Set Base" ₹23');
    console.log('   5. Select offpeak 1-6 AM');
    console.log('   6. Click "Close"');
    console.log('   7. Click "Save & Apply Changes"');
    console.log('   8. Run this script again');
    return;
  }
  
  console.log(`✅ Found ${rules.length} rules\n`);
  
  // Step 3: Analyze rules for correctness
  console.log('📍 Step 3: Analyzing rules for timezone correctness...\n');
  
  const closeRules = rules.filter(r => r.action === 'CLOSE');
  const priceRules = rules.filter(r => r.action === 'PRICE');
  
  console.log(`📊 Rule Breakdown:`);
  console.log(`   CLOSE: ${closeRules.length} rules`);
  console.log(`   PRICE: ${priceRules.length} rules`);
  
  let hasErrors = false;
  
  // Validate CLOSE rules (should cover IST 1:00-6:00 = UTC 19:30-00:30)
  console.log('\n🔍 Validating CLOSE rules...');
  const expectedCloseUtc = [
    { start: '19:30', end: '23:59' },
    { start: '00:00', end: '00:30' }
  ];
  
  closeRules.forEach((rule, idx) => {
    console.log(`\n   CLOSE Rule #${idx + 1} (${rule.unit || 'all courts'}):`);
    console.log(`   Database time_ranges (UTC):`, JSON.stringify(rule.time_ranges));
    
    // Convert to IST for display
    const istRanges = rule.time_ranges.map(tr => ({
      start: utcToIst(tr.start),
      end: utcToIst(tr.end)
    }));
    console.log(`   IST equivalent:`, JSON.stringify(istRanges));
    
    // Check if it covers IST 1:00-6:00 correctly
    const coversOffpeak = istRanges.some(tr => 
      (tr.start <= '01:00' && tr.end >= '06:00') ||
      (tr.start >= '01:00' && tr.start < '06:00') ||
      (tr.end > '01:00' && tr.end <= '06:00')
    );
    
    if (coversOffpeak) {
      console.log('   ✅ Correctly covers offpeak hours (1-6 AM IST)');
    } else {
      console.log('   ❌ DOES NOT cover offpeak hours correctly!');
      hasErrors = true;
    }
  });
  
  // Validate PRICE rules (should NOT overlap with CLOSE, and should be in correct UTC times)
  console.log('\n🔍 Validating PRICE rules...');
  
  priceRules.forEach((rule, idx) => {
    console.log(`\n   PRICE Rule #${idx + 1} (₹${rule.price}, ${rule.unit || 'all courts'}):`);
    console.log(`   Database time_ranges (UTC):`, JSON.stringify(rule.time_ranges));
    
    // Convert to IST for display
    const istRanges = rule.time_ranges.map(tr => ({
      start: utcToIst(tr.start),
      end: utcToIst(tr.end)
    }));
    console.log(`   IST equivalent:`, JSON.stringify(istRanges));
    
    // Check for malformed ranges (the bug symptom)
    const hasMalformed = rule.time_ranges.some(tr => {
      const [sh, sm] = tr.start.split(':').map(Number);
      const [eh, em] = tr.end.split(':').map(Number);
      const startMin = sh * 60 + sm;
      const endMin = eh * 60 + em;
      // Malformed if end < start AND it's not a day-wrap scenario
      return endMin < startMin && !(startMin > 1380 && endMin < 60);
    });
    
    if (hasMalformed) {
      console.log('   ❌ MALFORMED RANGE DETECTED (end < start without valid wrap)');
      hasErrors = true;
    } else {
      console.log('   ✅ Range structure looks correct');
    }
    
    // Check for overlap with offpeak CLOSE (IST 1-6 AM)
    const overlapsOffpeak = istRanges.some(tr => {
      const [sh, sm] = tr.start.split(':').map(Number);
      const [eh, em] = tr.end.split(':').map(Number);
      const startMin = sh * 60 + sm;
      const endMin = eh * 60 + em;
      const offpeakStart = 1 * 60; // 1:00 AM
      const offpeakEnd = 6 * 60; // 6:00 AM
      
      // Check overlap
      if (endMin < startMin) {
        // Day wrap case
        return (startMin < offpeakEnd || endMin > offpeakStart);
      } else {
        return (startMin < offpeakEnd && endMin > offpeakStart);
      }
    });
    
    if (overlapsOffpeak) {
      console.log('   ❌ OVERLAPS with offpeak hours (should be CLOSED, not PRICED)');
      hasErrors = true;
    } else {
      console.log('   ✅ Correctly avoids offpeak hours');
    }
  });
  
  // Step 4: Overall verdict
  console.log('\n\n📍 Step 4: Overall Verdict');
  console.log('='.repeat(60));
  
  if (hasErrors) {
    console.log('❌ TIMEZONE FIX VALIDATION FAILED');
    console.log('   Issues detected in rule time ranges.');
    console.log('   This indicates the fix may not be working correctly.');
  } else {
    console.log('✅ TIMEZONE FIX VALIDATION PASSED');
    console.log('   All rules have correct time ranges!');
    console.log('   UTC-to-IST conversion is working properly.');
  }
  
  console.log('\n📝 Expected correct structure:');
  console.log('   CLOSE: UTC 19:30-00:30 (IST 1:00-6:00)');
  console.log('   PRICE: UTC 00:30-18:30 (IST 6:00-0:00) + UTC 18:30-19:30 (IST 0:00-1:00)');
  console.log('          OR split into multiple non-overlapping ranges');
}

async function main() {
  try {
    await connect();
    await testTimezoneFix();
  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await disconnect();
  }
}

main();
