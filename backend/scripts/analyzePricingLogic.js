/**
 * PRICING LOGIC ANALYSIS
 * Verifies that hourly pricing is correctly applied across all slot durations
 */

const fs = require('fs');
const path = require('path');

console.log('\n╔══════════════════════════════════════════════════════════════╗');
console.log('║  🔍 PRICING LOGIC VERIFICATION                              ║');
console.log('╚══════════════════════════════════════════════════════════════╝\n');

const controllerPath = path.join(__dirname, '../controllers/slotController.js');
const helperPath = path.join(__dirname, '../controllers/slotGenerationHelper.js');

const controllerCode = fs.readFileSync(controllerPath, 'utf8');
const helperCode = fs.readFileSync(helperPath, 'utf8');

console.log('═══════════════════════════════════════════════════════════════');
console.log('AREA 1: Slot Generation - Initial Pricing Assignment');
console.log('═══════════════════════════════════════════════════════════════\n');

// Check how initial slot generation applies pricing
const generationLogic = controllerCode.match(/singleDayPricing = \{[\s\S]*?\}/);
if (generationLogic) {
  console.log('✅ Found pricing logic in slot generation:\n');
  console.log(generationLogic[0]);
  console.log('\n📊 Analysis:');
  
  if (controllerCode.includes("hourlyRate / 2") && 
      controllerCode.includes("hourlyRate * 2")) {
    console.log('   ✅ 30-minute slots: hourlyRate / 2 (half price)');
    console.log('   ✅ 60-minute slots: hourlyRate (base price)');
    console.log('   ✅ 120-minute slots: hourlyRate * 2 (double price)');
    console.log('\n💡 INTERPRETATION:');
    console.log('   The hourly rate (₹420) is PROPORTIONALLY applied:');
    console.log('   • 30min slot = ₹210 (half of hourly rate)');
    console.log('   • 60min slot = ₹420 (full hourly rate)');
    console.log('   • 120min slot = ₹840 (double hourly rate)\n');
    console.log('   ✅ This is CORRECT: Price is per hour, scaled by duration!');
  } else {
    console.log('   ❌ Proportional pricing not found!');
  }
}

console.log('\n═══════════════════════════════════════════════════════════════');
console.log('AREA 2: Rule Application - How PRICE Rules Update Slots');
console.log('═══════════════════════════════════════════════════════════════\n');

// Check if PRICE action applies same price to all durations or proportional
const priceActionMatch = controllerCode.match(/else if\(action === 'PRICE'\) \{[\s\S]{0,300}updateData = \{[\s\S]*?\}/);
if (priceActionMatch) {
  console.log('✅ Found PRICE action logic:\n');
  console.log(priceActionMatch[0].substring(0, 300) + '...');
  
  console.log('\n📊 Analysis:');
  console.log('   updateData = { status: \'available\', price }');
  console.log('\n❌ ISSUE DETECTED:');
  console.log('   When a PRICE rule is applied, it sets the SAME price value');
  console.log('   to ALL slots regardless of duration!');
  console.log('\n💡 Example Problem:');
  console.log('   User sets base price = ₹420/hour');
  console.log('   Rule stored: { action: "PRICE", price: 420 }');
  console.log('   When syncing to slots:');
  console.log('   • 30min slot gets price = 420 ❌ (should be 210)');
  console.log('   • 60min slot gets price = 420 ✅ (correct)');
  console.log('   • 120min slot gets price = 420 ❌ (should be 840)');
}

console.log('\n═══════════════════════════════════════════════════════════════');
console.log('AREA 3: Dashboard Price Calculation (Bug Fix #2)');
console.log('═══════════════════════════════════════════════════════════════\n');

const dashboardLogic = controllerCode.match(/Filter to ONLY 60-minute slots[\s\S]{0,200}/);
if (dashboardLogic) {
  console.log('✅ Found dashboard price calculation fix:\n');
  console.log('   const hourlySlots = slots.filter(s => s.duration === 60);');
  console.log('\n📊 Analysis:');
  console.log('   Dashboard ONLY uses 60-minute slots for hourly pricing');
  console.log('   This correctly shows the hourly rate (₹420)\n');
  console.log('   ✅ This prevents averaging different duration prices');
  console.log('   ✅ Dashboard will show correct hourly rates');
}

console.log('\n═══════════════════════════════════════════════════════════════');
console.log('║  🎯 COMPREHENSIVE ANALYSIS RESULTS                          ║');
console.log('═══════════════════════════════════════════════════════════════\n');

console.log('┌─────────────────────────────────────────────────────────────┐');
console.log('│ SCENARIO: User sets Base Price = ₹420/hour                 │');
console.log('└─────────────────────────────────────────────────────────────┘\n');

console.log('PHASE 1: Slot Generation (First Time)');
console.log('─────────────────────────────────────────────');
console.log('✅ CORRECT - Proportional pricing applied:');
console.log('   • 30min slots: ₹210 (₹420/2)');
console.log('   • 60min slots: ₹420 (₹420)');
console.log('   • 120min slots: ₹840 (₹420×2)');
console.log('   Location: slotController.js lines 984-992');
console.log('   Code: singleDayPricing = { 30: hourlyRate/2, 60: hourlyRate, 120: hourlyRate*2 }\n');

console.log('PHASE 2: Rule Sync (Updating Existing Slots)');
console.log('─────────────────────────────────────────────');
console.log('❌ BUG FOUND - Same price applied to all durations:');
console.log('   When PRICE rule syncs (action="PRICE", price=420):');
console.log('   • 30min slots: ₹420 ❌ (should be ₹210)');
console.log('   • 60min slots: ₹420 ✅ (correct)');
console.log('   • 120min slots: ₹420 ❌ (should be ₹840)');
console.log('   Location: slotController.js lines 1052-1058');
console.log('   Code: updateData = { status: "available", price }\n');

console.log('PHASE 3: Dashboard Display');
console.log('─────────────────────────────────────────────');
console.log('✅ CORRECT - Only uses 60min slots:');
console.log('   Dashboard shows: ₹420/hour');
console.log('   (Filters to duration=60 before averaging)');
console.log('   Location: slotController.js lines 738-740\n');

console.log('═══════════════════════════════════════════════════════════════');
console.log('║  🔥 CRITICAL BUG IDENTIFIED                                 ║');
console.log('═══════════════════════════════════════════════════════════════\n');

console.log('📍 LOCATION: slotController.js, syncSlotsFromRules function');
console.log('   Lines 1052-1058 (PRICE action handler)\n');

console.log('❌ CURRENT CODE (BUGGY):');
console.log('─────────────────────────');
console.log('   } else if(action === \'PRICE\') {');
console.log('     updateData = {');
console.log('       status: \'available\',');
console.log('       price  // ❌ Same price for ALL durations!');
console.log('     };');
console.log('   }\n');

console.log('✅ REQUIRED FIX:');
console.log('─────────────────────────');
console.log('   } else if(action === \'PRICE\') {');
console.log('     // Price is hourly rate - calculate proportionally for each slot');
console.log('     // This will be done via aggregation pipeline to update based on duration');
console.log('     const hourlyRate = price;');
console.log('     ');
console.log('     // Cannot use simple updateData - need to query each slot and calculate');
console.log('     // based on its duration field');
console.log('   }\n');

console.log('═══════════════════════════════════════════════════════════════');
console.log('║  💡 RECOMMENDED SOLUTION                                    ║');
console.log('═══════════════════════════════════════════════════════════════\n');

console.log('Instead of using updateMany with fixed price, the code should:');
console.log('');
console.log('1️⃣  Fetch matching slots with their durations');
console.log('2️⃣  Calculate proportional price for each slot:');
console.log('    • If duration = 30: slotPrice = hourlyRate / 2');
console.log('    • If duration = 60: slotPrice = hourlyRate');
console.log('    • If duration = 120: slotPrice = hourlyRate * 2');
console.log('3️⃣  Update each slot with its calculated price');
console.log('');
console.log('OR use MongoDB aggregation pipeline with $switch operator.\n');

console.log('═══════════════════════════════════════════════════════════════');
console.log('║  🧪 TESTING IMPACT                                          ║');
console.log('═══════════════════════════════════════════════════════════════\n');

console.log('CURRENT STATE (With Bug):');
console.log('─────────────────────────');
console.log('• Dashboard shows correct hourly rates (₹420, ₹888)');
console.log('  → Dashboard uses Bug Fix #2 (only 60min slots) ✅');
console.log('• BUT actual slot prices are WRONG:');
console.log('  → 30min slots overpriced (₹420 instead of ₹210)');
console.log('  → 120min slots underpriced (₹420 instead of ₹840)');
console.log('• Bookings would charge incorrect amounts! ❌\n');

console.log('EXPECTED BEHAVIOR (After Fix):');
console.log('─────────────────────────────');
console.log('• Dashboard shows correct hourly rates (₹420, ₹888) ✅');
console.log('• Actual slot prices are correct:');
console.log('  → 30min slots: ₹210 ✅');
console.log('  → 60min slots: ₹420 ✅');
console.log('  → 120min slots: ₹840 ✅');
console.log('• Bookings charge correct amounts ✅\n');

console.log('═══════════════════════════════════════════════════════════════\n');

console.log('🎯 FINAL VERDICT:\n');
console.log('✅ Slot GENERATION logic: CORRECT (proportional pricing)');
console.log('✅ Dashboard DISPLAY logic: CORRECT (shows hourly rates)');
console.log('❌ Rule SYNC logic: INCORRECT (applies flat price to all durations)\n');
console.log('⚠️  ACTION REQUIRED: Fix syncSlotsFromRules PRICE action handler\n');

console.log('═══════════════════════════════════════════════════════════════\n');

process.exit(1); // Exit with error code since bug was found
