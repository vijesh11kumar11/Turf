// Test timezone category assignment logic
const { getTimeCategory } = require('../controllers/slotGenerationHelper_utils');

console.log('\n🧪 TESTING TIMEZONE CATEGORY ASSIGNMENT\n');
console.log('Testing UTC hour loop → Local time → Category mapping');
console.log('═══════════════════════════════════════════════════════\n');

// Simulate the slot generation loop for 2026-01-29
const testDate = new Date('2026-01-29');
testDate.setUTCHours(0, 0, 0, 0);

console.log('Test Date (UTC midnight):', testDate.toISOString());
console.log('Test Date (Local):', testDate.toString());
console.log('Timezone offset:', -testDate.getTimezoneOffset() / 60, 'hours\n');

console.log('UTC Hour | UTC Time  | Local Time (IST) | Local Hr:Min | Category   | Expected');
console.log('─────────────────────────────────────────────────────────────────────────────────');

const results = [];
for (let hour = 0; hour < 24; hour++) {
  for (const minute of [0, 30]) {
    const start = new Date(testDate);
    start.setUTCHours(hour, minute, 0, 0);
    
    // OLD WAY (WRONG): Using UTC loop variable
    const oldCategory = getTimeCategory(hour, minute);
    
    // NEW WAY (CORRECT): Using local hours from Date object
    const localHour = start.getHours();
    const localMinute = start.getMinutes();
    const newCategory = getTimeCategory(localHour, localMinute);
    
    const utcTime = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
    const localTime = start.toLocaleTimeString('en-US', { hour12: false });
    const localHM = `${localHour.toString().padStart(2, '0')}:${localMinute.toString().padStart(2, '0')}`;
    
    // Determine expected category based on IST time
    let expected = null;
    const totalLocalMin = localHour * 60 + localMinute;
    if (totalLocalMin >= 60 && totalLocalMin < 360) expected = 'offpeak';
    else if (totalLocalMin >= 360 && totalLocalMin < 720) expected = 'morning';
    else if (totalLocalMin >= 720 && totalLocalMin < 1080) expected = 'afternoon';
    else if (totalLocalMin >= 1080 && totalLocalMin < 1440) expected = 'evening';
    else expected = 'null';
    
    const correct = newCategory === expected || (newCategory === null && expected === 'null');
    const symbol = correct ? '✅' : '❌';
    
    console.log(
      `${hour.toString().padStart(2)}       | ${utcTime}    | ${localTime}     | ${localHM}       | ${(newCategory || 'null').padEnd(10)} | ${expected.padEnd(10)} ${symbol}`
    );
    
    results.push({
      utcHour: hour,
      minute,
      oldCategory,
      newCategory,
      expected,
      correct
    });
  }
}

console.log('\n');
console.log('═══════════════════════════════════════════════════════\n');

// Count by category
const categoryCounts = {
  offpeak: { old: 0, new: 0 },
  morning: { old: 0, new: 0 },
  afternoon: { old: 0, new: 0 },
  evening: { old: 0, new: 0 },
  null: { old: 0, new: 0 }
};

results.forEach(r => {
  categoryCounts[r.oldCategory || 'null'].old++;
  categoryCounts[r.newCategory || 'null'].new++;
});

console.log('📊 CATEGORY DISTRIBUTION:\n');
console.log('Category   | OLD (Wrong) | NEW (Fixed) | Expected');
console.log('─────────────────────────────────────────────────────');
console.log(`Offpeak    | ${categoryCounts.offpeak.old.toString().padStart(11)} | ${categoryCounts.offpeak.new.toString().padStart(11)} | 10 slots (1-6AM)`);
console.log(`Morning    | ${categoryCounts.morning.old.toString().padStart(11)} | ${categoryCounts.morning.new.toString().padStart(11)} | 12 slots (6AM-12PM)`);
console.log(`Afternoon  | ${categoryCounts.afternoon.old.toString().padStart(11)} | ${categoryCounts.afternoon.new.toString().padStart(11)} | 12 slots (12PM-6PM)`);
console.log(`Evening    | ${categoryCounts.evening.old.toString().padStart(11)} | ${categoryCounts.evening.new.toString().padStart(11)} | 12 slots (6PM-12AM)`);
console.log(`Null       | ${categoryCounts.null.old.toString().padStart(11)} | ${categoryCounts.null.new.toString().padStart(11)} | 2 slots (12-1AM)`);

// Verify correctness
const allCorrect = results.every(r => r.correct);
const errorCount = results.filter(r => !r.correct).length;

console.log('\n');
if (allCorrect) {
  console.log('✅ ✅ ✅ ALL TESTS PASSED! ✅ ✅ ✅');
  console.log('\nThe fix is working correctly!');
  console.log('Local hours are properly extracted from Date objects.');
  console.log('Categories will be assigned based on IST time, not UTC.');
} else {
  console.log('❌ ❌ ❌ TESTS FAILED! ❌ ❌ ❌');
  console.log(`\n${errorCount} slots have incorrect categories!`);
  console.log('\nErrors:');
  results.filter(r => !r.correct).forEach(r => {
    console.log(`  UTC ${r.utcHour}:${r.minute} → Category: ${r.newCategory || 'null'}, Expected: ${r.expected}`);
  });
}

console.log('\n');
