/**
 * COMPLETE WORKFLOW ANALYSIS SCRIPT
 * 
 * Expected Workflow (as per user):
 * ================================
 * 
 * STEP 1: SELECT SPORT
 *   - User selects "badminton" from sport filter
 * 
 * STEP 2: CLICK "GENERATE SLOTS"
 *   - Calls: POST /owner/slots/generate
 *   - Creates: Slot documents for 24 hours (00:00-23:30)
 *   - With: DEFAULT VALUES (base price from singleDayPricing)
 *   - Should generate: ~288 slots (24 hours × 3 durations × 2 units × 2 time steps)
 * 
 * STEP 3: SET PRICES (Optional)
 *   - User can set base price (applies to all slots)
 *   - OR set category prices (morning, afternoon, evening, offpeak)
 *   - Creates: SlotRules for each category/action
 * 
 * STEP 4: CLICK "SAVE & APPLY CHANGES"
 *   - Calls: POST /owner/slots/sync-from-rules
 *   - Updates: Existing Slot documents based on SlotRules
 *   - Syncs: SlotRule time_ranges to Slot documents
 * 
 * Previous Behavior (user confirms):
 * ==================================
 * - Evening category worked properly before
 * - ₹4444 evening price (18:00-24:00) applied successfully
 * - Save & Apply synced SlotRules to Slots correctly
 * 
 * Current Problem:
 * ================
 * - Generation stops at 17:30 instead of 23:30
 * - Missing 6 hours of slots (18:00-24:00)
 * - Evening SlotRule finds 0 slots to update
 * 
 * This script will:
 * =================
 * 1. Check what was generated on Jan 29
 * 2. Compare with expected 24-hour generation
 * 3. Identify WHERE generation stopped
 * 4. Find WHY it stopped (error, limit, missing price)
 */

const mongoose = require('mongoose');
require('dotenv').config();

async function analyzeWorkflow() {
  await mongoose.connect(process.env.MONGODB_URI);
  
  const Slot = require('./models/Slot');
  const SlotRule = require('./models/SlotRule');
  const Owner = require('./models/Owner');
  
  console.log('\n' + '='.repeat(60));
  console.log('📊 COMPLETE WORKFLOW ANALYSIS');
  console.log('='.repeat(60) + '\n');
  
  // Get owner
  const owner = await Owner.findOne().lean();
  console.log('👤 Owner:', owner?.username || 'unknown');
  console.log('📧 Email:', owner?.email || 'unknown');
  
  // Analyze Jan 29 slots
  const today = new Date('2026-01-29');
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  
  const slots = await Slot.find({
    date: { $gte: today, $lt: tomorrow }
  }).sort({ startTime: 1 }).lean();
  
  console.log('\n📅 JAN 29 SLOT GENERATION ANALYSIS');
  console.log('-'.repeat(60));
  console.log('Total slots created:', slots.length);
  
  if (slots.length === 0) {
    console.log('❌ NO SLOTS GENERATED FOR JAN 29!');
    process.exit(0);
  }
  
  // Time coverage analysis
  const firstSlot = slots[0];
  const lastSlot = slots[slots.length - 1];
  
  const startHour = new Date(firstSlot.startTime).getUTCHours();
  const startMin = new Date(firstSlot.startTime).getUTCMinutes();
  const endHour = new Date(lastSlot.endTime).getUTCHours();
  const endMin = new Date(lastSlot.endTime).getUTCMinutes();
  
  console.log('\n⏰ TIME COVERAGE:');
  console.log(`  First slot: ${startHour.toString().padStart(2, '0')}:${startMin.toString().padStart(2, '0')}`);
  console.log(`  Last slot ends: ${endHour.toString().padStart(2, '0')}:${endMin.toString().padStart(2, '0')}`);
  
  // Expected vs Actual
  const durations = [...new Set(slots.map(s => s.durationMinutes))].sort((a,b) => a-b);
  const units = [...new Set(slots.map(s => s.unit?.toString()))];
  
  console.log('\n📊 GENERATION PARAMETERS:');
  console.log('  Durations:', durations.join(', '), 'minutes');
  console.log('  Units:', units.length);
  console.log('  Time steps: 30-min intervals (0, 30)');
  
  // Calculate expected slots
  const hoursExpected = 24; // 00:00 to 23:30
  const timeSteps = 2; // [0, 30]
  const expectedPerUnit = hoursExpected * durations.length * timeSteps;
  const expectedTotal = expectedPerUnit * units.length;
  
  console.log('\n🎯 EXPECTED GENERATION:');
  console.log(`  ${hoursExpected} hours × ${durations.length} durations × ${timeSteps} time steps × ${units.length} units`);
  console.log('  Expected total:', expectedTotal, 'slots');
  console.log('  Actual total:', slots.length, 'slots');
  console.log('  Missing:', expectedTotal - slots.length, 'slots');
  
  // Analyze by hour
  console.log('\n📈 HOURLY DISTRIBUTION:');
  const byHour = {};
  slots.forEach(s => {
    const h = new Date(s.startTime).getUTCHours();
    byHour[h] = (byHour[h] || 0) + 1;
  });
  
  const missingHours = [];
  for (let h = 0; h < 24; h++) {
    const count = byHour[h] || 0;
    const expected = durations.length * timeSteps * units.length;
    const status = count === expected ? '✅' : (count === 0 ? '❌' : '⚠️');
    console.log(`  Hour ${h.toString().padStart(2, '0')}: ${count}/${expected} slots ${status}`);
    if (count === 0) missingHours.push(h);
  }
  
  if (missingHours.length > 0) {
    console.log('\n❌ MISSING HOURS:', missingHours.map(h => h.toString().padStart(2, '0')).join(', '));
    console.log('   This is why evening category (18:00-24:00) shows 0 updates!');
  }
  
  // Check SlotRules
  const rules = await SlotRule.find({
    date_start: { $lte: tomorrow },
    date_end: { $gte: today }
  }).lean();
  
  console.log('\n📋 SLOTRULES FOR JAN 29:');
  console.log('Total rules:', rules.length);
  
  rules.forEach((r, i) => {
    const category = r.metadata?.category || 'base';
    const ranges = r.time_ranges || [];
    const rangeStr = ranges.map(tr => `${tr.start}-${tr.end}`).join(', ');
    console.log(`  ${i+1}. ${r.action} | ₹${r.price || 0} | ${category} | ${rangeStr}`);
  });
  
  // Analyze which rules can't apply
  console.log('\n🔍 RULE APPLICATION ANALYSIS:');
  for (const rule of rules) {
    const ranges = rule.time_ranges || [];
    if (ranges.length === 0) continue;
    
    for (const range of ranges) {
      const [startH, startM] = range.start.split(':').map(Number);
      const [endH, endM] = range.end.split(':').map(Number);
      
      // Count slots in this range
      const rangeSlots = slots.filter(s => {
        const slotH = new Date(s.startTime).getUTCHours();
        const slotM = new Date(s.startTime).getUTCMinutes();
        const slotTime = slotH * 60 + slotM;
        const rangeStartTime = startH * 60 + startM;
        const rangeEndTime = endH * 60 + endM;
        return slotTime >= rangeStartTime && slotTime < rangeEndTime;
      });
      
      const category = rule.metadata?.category || 'base';
      const status = rangeSlots.length > 0 ? '✅' : '❌';
      console.log(`  ${status} ${category} ${range.start}-${range.end}: ${rangeSlots.length} slots available`);
      
      if (rangeSlots.length === 0) {
        console.log(`     ⚠️ This rule CANNOT apply - no slots exist in this time range!`);
      }
    }
  }
  
  // Check creation metadata
  console.log('\n📝 GENERATION METADATA:');
  const creationTimes = [...new Set(slots.map(s => new Date(s.createdAt).toISOString()))];
  console.log('  Created in', creationTimes.length, 'batch(es)');
  console.log('  First batch:', creationTimes[0]);
  console.log('  Last batch:', creationTimes[creationTimes.length - 1]);
  
  // Check for generation errors/limits
  const prices = [...new Set(slots.map(s => s.price))].sort((a,b) => a-b);
  console.log('\n💰 PRICE DISTRIBUTION:');
  prices.forEach(p => {
    const count = slots.filter(s => s.price === p).length;
    console.log(`  ₹${p}: ${count} slots`);
  });
  
  // Final diagnosis
  console.log('\n' + '='.repeat(60));
  console.log('🎯 DIAGNOSIS');
  console.log('='.repeat(60));
  
  if (missingHours.length > 0) {
    console.log('\n❌ PROBLEM CONFIRMED:');
    console.log('   Generation stopped early!');
    console.log('   Missing hours:', missingHours.join(', '));
    console.log('   Last generated hour:', Math.max(...Object.keys(byHour).map(Number)));
    console.log('\n🔍 LIKELY CAUSES:');
    console.log('   1. Generation hit an error after hour 17');
    console.log('   2. Missing price data for hours 18-23');
    console.log('   3. Hardcoded limit somewhere');
    console.log('   4. Frontend only requested 0-17 hours');
    
    const eveningRule = rules.find(r => r.metadata?.category === 'evening');
    if (eveningRule) {
      console.log('\n💡 THIS IS WHY:');
      console.log('   Evening rule exists but cannot apply');
      console.log('   Needs slots in 18:00-24:00 range');
      console.log('   But those slots were never generated!');
    }
  } else {
    console.log('\n✅ All 24 hours covered');
  }
  
  console.log('\n' + '='.repeat(60));
  
  await mongoose.disconnect();
}

analyzeWorkflow().catch(console.error);
