/**
 * BUG FIX VERIFICATION SCRIPT
 * Analyzes slotController.js to confirm bug fixes are implemented
 */

const fs = require('fs');
const path = require('path');

console.log('\n╔══════════════════════════════════════════════════════════════╗');
console.log('║  🔍 BUG FIX VERIFICATION ANALYSIS                           ║');
console.log('╚══════════════════════════════════════════════════════════════╝\n');

const controllerPath = path.join(__dirname, '../controllers/slotController.js');
const code = fs.readFileSync(controllerPath, 'utf8');
const lines = code.split('\n');

// ============================================================
// BUG FIX #1: Category Filtering Removal
// ============================================================
console.log('═══════════════════════════════════════════════════════════════');
console.log('BUG FIX #1: Category Filtering in syncSlotsFromRules');
console.log('═══════════════════════════════════════════════════════════════\n');

const buggyPattern1 = /if\s*\(\s*category.*query\.category\s*=\s*category/;
const fixedPattern1 = /not used for filtering - time range only/;

const hasBuggyCode1 = buggyPattern1.test(code);
const hasFixedCode1 = fixedPattern1.test(code);

console.log('🔎 Searching for BUGGY code pattern:');
console.log('   if(category && category !== \'none\') { query.category = category; }');
console.log(`   Result: ${hasBuggyCode1 ? '❌ FOUND (BAD!)' : '✅ NOT FOUND (GOOD!)'}\n`);

console.log('🔎 Searching for FIXED code pattern:');
console.log('   "(not used for filtering - time range only)"');
console.log(`   Result: ${hasFixedCode1 ? '✅ FOUND (GOOD!)' : '❌ NOT FOUND (BAD!)'}\n`);

// Find exact location
const fixedLine1 = lines.findIndex(l => l.includes('not used for filtering - time range only'));
if (fixedLine1 !== -1) {
  console.log(`📍 Fixed code location: Line ${fixedLine1 + 1}`);
  console.log(`   ${lines[fixedLine1].trim()}\n`);
}

// Check for comment explaining the fix
const explanationPattern = /DO NOT filter by category.*prevents time-based rules/;
const hasExplanation = explanationPattern.test(code);
console.log(`📝 Explanation comment present: ${hasExplanation ? '✅ YES' : '❌ NO'}\n`);

if (hasExplanation) {
  const commentLine = lines.findIndex(l => l.includes('DO NOT filter by category'));
  console.log(`   Line ${commentLine + 1}: ${lines[commentLine].trim()}`);
  console.log(`   Line ${commentLine + 2}: ${lines[commentLine + 1].trim()}`);
  console.log(`   Line ${commentLine + 3}: ${lines[commentLine + 2].trim()}\n`);
}

const fix1Status = !hasBuggyCode1 && hasFixedCode1 && hasExplanation;
console.log('─────────────────────────────────────────────────────────────');
console.log(`✨ BUG FIX #1 STATUS: ${fix1Status ? '✅ FULLY IMPLEMENTED' : '❌ NOT FIXED'}`);
console.log('─────────────────────────────────────────────────────────────\n\n');

// ============================================================
// BUG FIX #2: Price Calculation - 60-minute Slots Only
// ============================================================
console.log('═══════════════════════════════════════════════════════════════');
console.log('BUG FIX #2: Price Calculation Using Only 60-Minute Slots');
console.log('═══════════════════════════════════════════════════════════════\n');

const buggyPattern2 = /const slots = await Slot\.find.*\.select\(['"]category price['"]\)/;
const fixedPattern2a = /\.select\(['"]category price duration['"]\)/;
const fixedPattern2b = /const hourlySlots = slots\.filter\(s => s\.duration === 60\)/;
const fixedPattern2c = /Filtered to.*60-minute slots/;

const hasBuggyCode2 = buggyPattern2.test(code);
const hasFixedCode2a = fixedPattern2a.test(code);
const hasFixedCode2b = fixedPattern2b.test(code);
const hasFixedCode2c = fixedPattern2c.test(code);

console.log('🔎 Searching for BUGGY code pattern:');
console.log('   .select(\'category price\') - WITHOUT duration field');
console.log(`   Result: ${hasBuggyCode2 ? '❌ FOUND (BAD!)' : '✅ NOT FOUND (GOOD!)'}\n`);

console.log('🔎 Searching for FIXED code patterns:');
console.log('   1. .select(\'category price duration\') - includes duration');
console.log(`      Result: ${hasFixedCode2a ? '✅ FOUND' : '❌ NOT FOUND'}\n`);

console.log('   2. const hourlySlots = slots.filter(s => s.duration === 60)');
console.log(`      Result: ${hasFixedCode2b ? '✅ FOUND' : '❌ NOT FOUND'}\n`);

console.log('   3. Log message: "Filtered to X 60-minute slots"');
console.log(`      Result: ${hasFixedCode2c ? '✅ FOUND' : '❌ NOT FOUND'}\n`);

// Find exact locations
const selectLine = lines.findIndex(l => l.includes('.select(\'category price duration\')'));
if (selectLine !== -1) {
  console.log(`📍 Duration field addition: Line ${selectLine + 1}`);
  console.log(`   ${lines[selectLine].trim()}\n`);
}

const filterLine = lines.findIndex(l => l.includes('const hourlySlots = slots.filter'));
if (filterLine !== -1) {
  console.log(`📍 60-minute filter: Line ${filterLine + 1}`);
  console.log(`   ${lines[filterLine].trim()}\n`);
}

const logLine = lines.findIndex(l => l.includes('Filtered to') && l.includes('60-minute slots'));
if (logLine !== -1) {
  console.log(`📍 Verification log: Line ${logLine + 1}`);
  console.log(`   ${lines[logLine].trim()}\n`);
}

// Check if hourlySlots is used for price calculation
const usesHourlySlots = code.includes('hourlySlots.forEach');
console.log(`📊 Uses hourlySlots for price calculation: ${usesHourlySlots ? '✅ YES' : '❌ NO'}\n`);

if (usesHourlySlots) {
  const usageLine = lines.findIndex(l => l.includes('hourlySlots.forEach'));
  console.log(`   Line ${usageLine + 1}: ${lines[usageLine].trim()}\n`);
}

const fix2Status = hasFixedCode2a && hasFixedCode2b && hasFixedCode2c && usesHourlySlots;
console.log('─────────────────────────────────────────────────────────────');
console.log(`✨ BUG FIX #2 STATUS: ${fix2Status ? '✅ FULLY IMPLEMENTED' : '❌ NOT FIXED'}`);
console.log('─────────────────────────────────────────────────────────────\n\n');

// ============================================================
// FINAL SUMMARY
// ============================================================
console.log('╔══════════════════════════════════════════════════════════════╗');
console.log('║  📊 FINAL VERIFICATION SUMMARY                              ║');
console.log('╚══════════════════════════════════════════════════════════════╝\n');

const allFixed = fix1Status && fix2Status;

console.log(`BUG FIX #1 (Category Filtering):     ${fix1Status ? '✅ FIXED' : '❌ NOT FIXED'}`);
console.log(`BUG FIX #2 (Price Calculation):      ${fix2Status ? '✅ FIXED' : '❌ NOT FIXED'}\n`);

console.log('─────────────────────────────────────────────────────────────\n');

if (allFixed) {
  console.log('🎉 ALL BUG FIXES ARE PROPERLY IMPLEMENTED!');
  console.log('');
  console.log('✅ What works now:');
  console.log('   • CLOSE rules match slots by TIME RANGE ONLY');
  console.log('   • Category filtering removed (was blocking matches)');
  console.log('   • Price calculation uses ONLY 60-minute slots');
  console.log('   • No more incorrect price averaging across durations');
  console.log('');
  console.log('📋 Expected behavior:');
  console.log('   • CLOSE rule (1-6 AM): Should match ~50 slots (not 3!)');
  console.log('   • Dashboard prices: Only hourly rates (e.g., ₹420, ₹888)');
  console.log('   • No ₹75, ₹150, ₹300 multi-duration prices');
  console.log('');
  console.log('🚀 READY FOR TESTING!');
} else {
  console.log('⚠️  ISSUES DETECTED - NOT ALL FIXES IMPLEMENTED');
  console.log('');
  if (!fix1Status) {
    console.log('❌ BUG FIX #1 incomplete:');
    if (hasBuggyCode1) console.log('   • Old category filtering code still present');
    if (!hasFixedCode1) console.log('   • Missing fixed log message');
    if (!hasExplanation) console.log('   • Missing explanation comment');
  }
  if (!fix2Status) {
    console.log('❌ BUG FIX #2 incomplete:');
    if (!hasFixedCode2a) console.log('   • Duration field not added to .select()');
    if (!hasFixedCode2b) console.log('   • Missing hourlySlots filter');
    if (!hasFixedCode2c) console.log('   • Missing verification log');
    if (!usesHourlySlots) console.log('   • Not using hourlySlots for calculation');
  }
  console.log('');
  console.log('❗ Backend server needs code updates before testing');
}

console.log('\n═══════════════════════════════════════════════════════════════\n');

// Exit with status code
process.exit(allFixed ? 0 : 1);
