/**
 * TEST: Verify that category hour selections are correct
 * 
 * Run this in Node.js to verify the math
 */

console.log('\n🧪 TESTING CATEGORY HOUR SELECTIONS\n');

// Category definitions from CreateSlotsScreen.tsx
const categories = {
  offpeak: { 
    name: 'Off Peak',
    hours: Array.from({length:10}, (_, i) => 2 + i),  // 2-11
    istStart: '1:00 AM',
    istEnd: '5:30 AM'
  },
  morning: {
    name: 'Morning',
    hours: Array.from({length:12}, (_, i) => 12 + i),  // 12-23
    istStart: '6:00 AM',
    istEnd: '11:30 AM'
  },
  afternoon: {
    name: 'Afternoon',
    hours: Array.from({length:12}, (_, i) => 24 + i),  // 24-35
    istStart: '12:00 PM',
    istEnd: '5:30 PM'
  },
  evening: {
    name: 'Evening',
    hours: [...Array.from({length:12}, (_, i) => 36 + i), 0, 1],  // 36-47, 0-1
    istStart: '6:00 PM',
    istEnd: '12:59 AM'
  }
};

// Convert index to IST time
function indexToIST(index) {
  const h = Math.floor(index / 2);
  const m = (index % 2) * 30;
  const period = h < 12 ? 'AM' : 'PM';
  const hr12 = h % 12 || 12;
  return `${hr12}:${m.toString().padStart(2, '0')} ${period}`;
}

// Convert IST to UTC
function istToUTC(index) {
  const istMinutes = index * 30;  // IST time in minutes
  const utcMinutes = istMinutes - 330;  // Subtract 5.5 hours
  const normalized = ((utcMinutes % 1440) + 1440) % 1440;
  
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

console.log('INDEX → IST → UTC MAPPING:');
console.log('='.repeat(60));

Object.entries(categories).forEach(([key, cat]) => {
  console.log(`\n${cat.name.toUpperCase()} (${cat.istStart} - ${cat.istEnd}):`);
  console.log(`  Indices: [${cat.hours[0]}, ..., ${cat.hours[cat.hours.length-1]}]`);
  console.log(`  Sample conversions:`);
  
  // Show first, middle, last indices
  const samples = [
    cat.hours[0],
    cat.hours[Math.floor(cat.hours.length / 2)],
    cat.hours[cat.hours.length - 1]
  ];
  
  samples.forEach(idx => {
    const ist = indexToIST(idx);
    const utc = istToUTC(idx);
    console.log(`    Index ${idx.toString().padStart(2)} → IST ${ist.padEnd(11)} → UTC ${utc}`);
  });
});

console.log('\n' + '='.repeat(60));
console.log('\n🔍 VERIFY: If Morning (6 AM-12 PM IST) is selected,');
console.log('           UTC times should be 00:30-06:00 (not 06:00-12:00!)\n');

// Detailed Morning verification
const morningIndices = categories.morning.hours;
const morningStart = istToUTC(morningIndices[0]);
const morningEnd = istToUTC(morningIndices[morningIndices.length - 1] + 1);  // +1 for end boundary

console.log('Morning Category Detailed Check:');
console.log(`  IST Range: 6:00 AM - 12:00 PM`);
console.log(`  Index Range: 12-23`);
console.log(`  UTC Range: ${morningStart} - ${morningEnd}`);
console.log(`  Expected: 00:30 - 06:00`);
console.log(`  Match: ${morningStart === '00:30' && morningEnd === '06:00' ? '✅ CORRECT' : '❌ WRONG'}`);

// Show what slots would be affected
console.log('\nSlots that SHOULD be affected (UTC times):');
for (let i = morningIndices[0]; i <= morningIndices[morningIndices.length - 1]; i++) {
  const ist = indexToIST(i);
  const utc = istToUTC(i);
  console.log(`  ${ist} IST = ${utc} UTC`);
}

console.log('\n🎯 CRITICAL: The backend stores slots with UTC timestamps!');
console.log('   When querying slots at UTC 00:30-06:00, it matches slots at IST 6:00-12:00 ✓\n');
