const { getTimeCategory } = require('../controllers/slotGenerationHelper_utils');

console.log('Testing category boundary conditions:\n');

const testCases = [
  { hour: 0, minute: 0, expected: 'evening', desc: '12:00 AM (midnight)' },
  { hour: 0, minute: 30, expected: 'evening', desc: '12:30 AM' },
  { hour: 0, minute: 59, expected: 'evening', desc: '12:59 AM (last minute of evening)' },
  { hour: 1, minute: 0, expected: 'offpeak', desc: '1:00 AM (first minute of offpeak)' },
  { hour: 1, minute: 30, expected: 'offpeak', desc: '1:30 AM' },
  { hour: 5, minute: 59, expected: 'offpeak', desc: '5:59 AM (last minute of offpeak)' },
  { hour: 6, minute: 0, expected: 'morning', desc: '6:00 AM (first minute of morning)' },
  { hour: 11, minute: 59, expected: 'morning', desc: '11:59 AM' },
  { hour: 12, minute: 0, expected: 'afternoon', desc: '12:00 PM' },
  { hour: 17, minute: 59, expected: 'afternoon', desc: '5:59 PM' },
  { hour: 18, minute: 0, expected: 'evening', desc: '6:00 PM (first minute of evening PM)' },
  { hour: 23, minute: 59, expected: 'evening', desc: '11:59 PM' },
];

let passed = 0;
let failed = 0;

testCases.forEach(({ hour, minute, expected, desc }) => {
  const result = getTimeCategory(hour, minute);
  const status = result === expected ? '✅ PASS' : '❌ FAIL';
  
  if (result === expected) {
    passed++;
  } else {
    failed++;
    console.log(`${status} - ${desc} => got "${result}", expected "${expected}"`);
  }
});

console.log(`\n${'='.repeat(60)}`);
console.log(`Total: ${testCases.length} tests`);
console.log(`✅ Passed: ${passed}`);
console.log(`❌ Failed: ${failed}`);

if (failed === 0) {
  console.log('\n🎉 All tests passed! Categories are correctly defined.');
} else {
  console.log('\n⚠️  Some tests failed. Check the category boundaries.');
}
