// Test to calculate expected time ranges for basketball offpeak scenario

const timezoneOffsetMinutes = -330; // IST = UTC+5:30

// Scenario: User clicks "Set Base" with all 48 indices (0-47)
// Then clicks "Offpeak" 1-6 AM and marks as CLOSED indices [2-11]
// System should create:
// 1. CLOSE rule for offpeak
// 2. Remaining PRICE rules (no change from original since CLOSE was added on top)

console.log('=== SCENARIO: Set Base ₹23, then Close Offpeak 1-6 AM ===\n');

// Original BASE PRICE: all 48 indices
const allIndices = Array.from({length: 48}, (_, i) => i);
console.log('Step 1: Set Base ₹23 for all', allIndices.length, 'segments');

// Calculate UTC range for full day
const fullDayStart = 0 * 30;     // 0:00 IST
const fullDayEnd = 48 * 30;      // 24:00 IST (midnight next day)
const fullDayStartUTC = fullDayStart + timezoneOffsetMinutes; // -330
const fullDayEndUTC = fullDayEnd + timezoneOffsetMinutes;     // 1110

const fullDayStartNorm = ((fullDayStartUTC % 1440) + 1440) % 1440; // 1110 = 18:30
const fullDayEndNorm = ((fullDayEndUTC % 1440) + 1440) % 1440;     // 1110 = 18:30

console.log('  Full day wraps: start =', fullDayStartNorm, 'min (18:30), end =', fullDayEndNorm, 'min (18:30)');
console.log('  This creates TWO ranges:');
console.log('    Range 1: {start: "18:30", end: "23:59"}');
console.log('    Range 2: {start: "00:00", end: "18:30"}');
console.log('');

// Step 2: Close offpeak
const offpeakIndices = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]; // 1:00 AM - 6:00 AM IST
console.log('Step 2: Close offpeak indices', offpeakIndices, '(1-6 AM IST)');

const offpeakStart = 2 * 30;     // 60 min = 1:00 AM
const offpeakEnd = 12 * 30;      // 360 min = 6:00 AM
const offpeakStartUTC = offpeakStart + timezoneOffsetMinutes; // 60 + (-330) = -270
const offpeakEndUTC = offpeakEnd + timezoneOffsetMinutes;     // 360 + (-330) = 30

const offpeakStartNorm = ((offpeakStartUTC % 1440) + 1440) % 1440; // 1170 = 19:30
const offpeakEndNorm = ((offpeakEndUTC % 1440) + 1440) % 1440;     // 30 = 0:30

console.log('  Offpeak UTC range: {start: "19:30", end: "00:30"}');
console.log('');

console.log('=== EXPECTED DATABASE RESULT ===');
console.log('Total rules per unit: 3');
console.log('  Rule 1 (PRICE): {start: "18:30", end: "23:59"}, price: 23, category: "base"');
console.log('  Rule 2 (PRICE): {start: "00:00", end: "18:30"}, price: 23, category: "base"');
console.log('  Rule 3 (CLOSE): {start: "19:30", end: "00:30"}, category: "offpeak"');
console.log('');

console.log('=== ACTUAL DATABASE (from query earlier) ===');
console.log('Rule 1 (PRICE): [{"start":"18:30","end":"19:30"},{"start":"00:30","end":"18:00"}]');
console.log('  ❌ WRONG: Should be {"start":"18:30","end":"23:59"}');
console.log('  ❌ WRONG: Should be {"start":"00:00","end":"18:30"} but got "18:00" (30min short!)');
console.log('');
console.log('Rule 2 (CLOSE): [{"start":"19:30","end":"00:30"}]');
console.log('  ✅ CORRECT');
console.log('');

console.log('=== BUG IDENTIFIED ===');
console.log('When CLOSE rule is added, the BASE PRICE rules are being RECREATED incorrectly!');
console.log('The system is trying to subtract offpeak from base price ranges,');
console.log('but the calculation is WRONG - it creates malformed ranges.');
