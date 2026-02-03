/**
 * Test script to verify IST to UTC conversion for category time ranges
 * Run this to confirm the fix for morning/offpeak category bug
 */

// Simulate the buildTodayRanges function logic
function testISTtoUTC(hourIndex) {
  const istMinutes = hourIndex * 30;
  const utcMinutes = istMinutes - 330; // IST to UTC conversion
  const utcNormalized = ((utcMinutes % (24 * 60)) + (24 * 60)) % (24 * 60);
  
  const istHour = Math.floor(istMinutes / 60);
  const istMin = istMinutes % 60;
  const utcHour = Math.floor(utcNormalized / 60);
  const utcMin = utcNormalized % 60;
  
  return {
    index: hourIndex,
    istTime: `${String(istHour).padStart(2, '0')}:${String(istMin).padStart(2, '0')}`,
    istMinutes,
    utcTime: `${String(utcHour).padStart(2, '0')}:${String(utcMin).padStart(2, '0')}`,
    utcMinutes: utcNormalized
  };
}

console.log('\n🧪 IST TO UTC CONVERSION TEST\n');
console.log('='.repeat(80));

// Test Morning category (6 AM - 12 PM IST) = indices 12-23
console.log('\n📅 MORNING CATEGORY (6 AM - 12 PM IST):');
console.log('-'.repeat(80));
console.log('Index | IST Time | UTC Time | Expected | Status');
console.log('-'.repeat(80));

const morningTests = [
  { idx: 12, expected: '00:30' }, // 6:00 AM IST
  { idx: 13, expected: '01:00' }, // 6:30 AM IST
  { idx: 14, expected: '01:30' }, // 7:00 AM IST
  { idx: 20, expected: '04:30' }, // 10:00 AM IST
  { idx: 23, expected: '06:00' }, // 11:30 AM IST
];

morningTests.forEach(test => {
  const result = testISTtoUTC(test.idx);
  const pass = result.utcTime === test.expected;
  console.log(`  ${String(test.idx).padStart(2)} | ${result.istTime} | ${result.utcTime} | ${test.expected} | ${pass ? '✅' : '❌'}`);
});

// Test Offpeak category (1 AM - 6 AM IST) = indices 2-11
console.log('\n📅 OFFPEAK CATEGORY (1 AM - 6 AM IST):');
console.log('-'.repeat(80));
console.log('Index | IST Time | UTC Time | Expected | Status | Note');
console.log('-'.repeat(80));

const offpeakTests = [
  { idx: 2, expected: '19:30', note: '(prev day)' }, // 1:00 AM IST
  { idx: 3, expected: '20:00', note: '(prev day)' }, // 1:30 AM IST
  { idx: 8, expected: '22:30', note: '(prev day)' }, // 4:00 AM IST
  { idx: 11, expected: '00:00', note: '(midnight)' }, // 5:30 AM IST
];

offpeakTests.forEach(test => {
  const result = testISTtoUTC(test.idx);
  const pass = result.utcTime === test.expected;
  console.log(`  ${String(test.idx).padStart(2)} | ${result.istTime} | ${result.utcTime} | ${test.expected} | ${pass ? '✅' : '❌'} | ${test.note}`);
});

// Test Afternoon category (12 PM - 6 PM IST) = indices 24-35
console.log('\n📅 AFTERNOON CATEGORY (12 PM - 6 PM IST):');
console.log('-'.repeat(80));
console.log('Index | IST Time | UTC Time | Expected | Status');
console.log('-'.repeat(80));

const afternoonTests = [
  { idx: 24, expected: '06:30' }, // 12:00 PM IST
  { idx: 28, expected: '08:30' }, // 2:00 PM IST
  { idx: 35, expected: '12:00' }, // 5:30 PM IST
];

afternoonTests.forEach(test => {
  const result = testISTtoUTC(test.idx);
  const pass = result.utcTime === test.expected;
  console.log(`  ${String(test.idx).padStart(2)} | ${result.istTime} | ${result.utcTime} | ${test.expected} | ${pass ? '✅' : '❌'}`);
});

// Test Evening category (6 PM - 12 AM IST) = indices 36-47
console.log('\n📅 EVENING CATEGORY (6 PM - 12 AM IST):');
console.log('-'.repeat(80));
console.log('Index | IST Time | UTC Time | Expected | Status');
console.log('-'.repeat(80));

const eveningTests = [
  { idx: 36, expected: '12:30' }, // 6:00 PM IST
  { idx: 40, expected: '14:30' }, // 8:00 PM IST
  { idx: 47, expected: '18:00' }, // 11:30 PM IST
];

eveningTests.forEach(test => {
  const result = testISTtoUTC(test.idx);
  const pass = result.utcTime === test.expected;
  console.log(`  ${String(test.idx).padStart(2)} | ${result.istTime} | ${result.utcTime} | ${test.expected} | ${pass ? '✅' : '❌'}`);
});

// Summary
console.log('\n'.repeat(2));
console.log('='.repeat(80));
console.log('🎯 CONVERSION FORMULA VERIFICATION');
console.log('='.repeat(80));
console.log('IST to UTC: IST_minutes - 330 = UTC_minutes');
console.log('UTC to IST: UTC_minutes + 330 = IST_minutes');
console.log('\nExample: 6:00 AM IST');
console.log('  IST minutes: 6 * 60 = 360');
console.log('  UTC minutes: 360 - 330 = 30');
console.log('  UTC time: 00:30 ✅');
console.log('\nExample: 1:00 AM IST (wraps to previous day)');
console.log('  IST minutes: 1 * 60 = 60');
console.log('  UTC minutes: 60 - 330 = -270');
console.log('  Normalized: (-270 + 1440) % 1440 = 1170');
console.log('  UTC time: 1170 / 60 = 19 hours 30 min = 19:30 ✅');
console.log('='.repeat(80));
console.log('\n');
