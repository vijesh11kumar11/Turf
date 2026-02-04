// Debug script to understand time range matching

const dateStart = new Date('2026-02-04T00:00:00.000Z');
const dateEnd = new Date(dateStart);
dateEnd.setUTCDate(dateEnd.getUTCDate() + 1);

console.log('Date range:', dateStart.toISOString(), 'to', dateEnd.toISOString());
console.log('');

// Offpeak rule: 19:30-00:30 UTC
const range = { start: '19:30', end: '00:30' };

const [startHour, startMin] = range.start.split(':').map(Number);
const [endHour, endMin] = range.end.split(':').map(Number);

console.log('Rule time range:', range.start, '-', range.end);
console.log('Parsed:', `${startHour}:${startMin} - ${endHour}:${endMin}`);
console.log('');

// NEW FIXED LOGIC: No IST date adjustment
console.log('Using FIXED logic (no IST date adjustment)');

let baseDate = new Date(dateStart);
console.log('Using SAME UTC day:', baseDate.toISOString().split('T')[0]);

const rangeStart = new Date(baseDate);
rangeStart.setUTCHours(startHour, startMin, 0, 0);

const rangeEnd = new Date(baseDate);
rangeEnd.setUTCHours(endHour, endMin, 0, 0);

// If range crosses midnight
if(endHour < startHour || (endHour === startHour && endMin < startMin)) {
  console.log('Range crosses midnight!');
  rangeEnd.setUTCDate(rangeEnd.getUTCDate() + 1);
}

console.log('');
console.log('Range start:', rangeStart.toISOString());
console.log('Range end:', rangeEnd.toISOString());
console.log('');

// Show what slots would match
console.log('This would match slots with:');
console.log('  startTime < ', rangeEnd.toISOString());
console.log('  endTime > ', rangeStart.toISOString());
console.log('');

// List specific hours that should match
console.log('Slots that SHOULD match (in IST 1 AM - 6:30 AM):');
const istSlots = [
  '19:30 UTC = 1:00 AM IST',
  '20:00 UTC = 1:30 AM IST',
  '20:30 UTC = 2:00 AM IST',
  '21:00 UTC = 2:30 AM IST',
  '21:30 UTC = 3:00 AM IST',
  '22:00 UTC = 3:30 AM IST',
  '22:30 UTC = 4:00 AM IST',
  '23:00 UTC = 4:30 AM IST',
  '23:30 UTC = 5:00 AM IST',
  '00:00 UTC = 5:30 AM IST',
  '00:30 UTC = 6:00 AM IST',
];
istSlots.forEach(s => console.log('  ', s));
console.log('');

// Check if they would be in range
console.log('Checking if UTC times fall within calculated range:');
const testTimes = ['19:30', '20:00', '23:30', '00:00', '00:30'];
testTimes.forEach(time => {
  const [h, m] = time.split(':').map(Number);
  const slotStart = new Date(dateStart);
  slotStart.setUTCHours(h, m, 0, 0);
  
  const slotEnd = new Date(slotStart);
  slotEnd.setUTCMinutes(slotEnd.getUTCMinutes() + 30);
  
  // A slot overlaps if: slot.startTime < rangeEnd AND slot.endTime > rangeStart
  const overlaps = slotStart < rangeEnd && slotEnd > rangeStart;
  
  console.log(`  ${time} UTC (slot ${slotStart.toISOString()} to ${slotEnd.toISOString()}): ${overlaps ? '✓ MATCHES' : '✗ NO MATCH'}`);
});
