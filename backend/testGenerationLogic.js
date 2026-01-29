/**
 * TEST SLOT GENERATION LOGIC
 * 
 * This script simulates the exact generation logic to find WHERE it stops
 */

const mongoose = require('dotenv').config();

// Simulate the generation loop from performSlotGeneration
function simulateGeneration(params) {
  const {
    from,
    to,
    durations = [30, 60, 120],
    singleDayPricing = { '30': '500', '60': '900', '120': '1500' },
    targetUnits = 2,
    eveningHour = 18,
    closeHours = []
  } = params;
  
  console.log('\n' + '='.repeat(60));
  console.log('🧪 SIMULATING SLOT GENERATION');
  console.log('='.repeat(60));
  console.log('\n📥 Parameters:');
  console.log('  Date:', from.toISOString().split('T')[0]);
  console.log('  Durations:', durations.join(', '));
  console.log('  Units:', targetUnits);
  console.log('  Evening hour:', eveningHour);
  console.log('  Single day pricing:', JSON.stringify(singleDayPricing));
  
  let constructed = 0;
  let skippedNoPrice = 0;
  const slotsByHour = {};
  
  console.log('\n⚙️ GENERATION SIMULATION:');
  console.log('-'.repeat(60));
  
  for (let day = new Date(from); day <= to; day.setDate(day.getDate() + 1)) {
    const dayClone = new Date(day);
    const dayType = [0, 6].includes(dayClone.getDay()) ? 'weekend' : 'weekday';
    
    console.log(`\n📅 Processing date: ${dayClone.toISOString().split('T')[0]}`);
    
    for (let hour = 0; hour < 24; hour++) {
      const minuteSteps = durations.includes(30) ? [0, 30] : [0];
      let hourSlots = 0;
      let hourSkipped = 0;
      
      for (const minute of minuteSteps) {
        for (const dur of durations) {
          if (dur === 30 && minute === 30) { /* allowed */ }
          
          const start = new Date(dayClone);
          start.setHours(hour, minute, 0, 0);
          const end = new Date(start.getTime() + dur * 60000);
          
          // Check if crosses midnight
          if (end.getDate() !== start.getDate()) {
            console.log(`    Hour ${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')} [${dur}min] - SKIP (crosses midnight)`);
            continue;
          }
          
          const band = start.getHours() >= eveningHour ? 'evening' : 'day';
          
          // Get price
          let price;
          if (singleDayPricing) {
            price = singleDayPricing[String(dur)];
          }
          
          if (price == null) {
            skippedNoPrice++;
            hourSkipped++;
            console.log(`    Hour ${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')} [${dur}min] - SKIP (no price)`);
            continue;
          }
          
          let status = closeHours.includes(hour) ? 'closed' : 'available';
          
          // Generate for each unit
          for (let u = 0; u < targetUnits; u++) {
            constructed++;
            hourSlots++;
          }
        }
      }
      
      slotsByHour[hour] = (slotsByHour[hour] || 0) + hourSlots;
      
      if (hourSlots > 0) {
        console.log(`  ✅ Hour ${hour.toString().padStart(2, '0')}: Generated ${hourSlots} slots`);
      } else {
        console.log(`  ❌ Hour ${hour.toString().padStart(2, '0')}: Generated 0 slots (${hourSkipped} skipped - no price)`);
      }
    }
  }
  
  console.log('\n' + '='.repeat(60));
  console.log('📊 SIMULATION RESULTS');
  console.log('='.repeat(60));
  console.log('  Total constructed:', constructed);
  console.log('  Skipped (no price):', skippedNoPrice);
  
  console.log('\n📈 HOURLY BREAKDOWN:');
  for (let h = 0; h < 24; h++) {
    const count = slotsByHour[h] || 0;
    const expected = durations.length * 2 * targetUnits; // 3 durations × 2 time steps × 2 units
    const status = count === expected ? '✅' : (count === 0 ? '❌' : '⚠️');
    console.log(`  Hour ${h.toString().padStart(2, '0')}: ${count}/${expected} slots ${status}`);
  }
  
  const missingHours = [];
  for (let h = 0; h < 24; h++) {
    if (!slotsByHour[h] || slotsByHour[h] === 0) {
      missingHours.push(h);
    }
  }
  
  if (missingHours.length > 0) {
    console.log('\n❌ MISSING HOURS:', missingHours.map(h => h.toString().padStart(2, '0')).join(', '));
  } else {
    console.log('\n✅ ALL 24 HOURS GENERATED!');
  }
  
  return { constructed, skippedNoPrice, slotsByHour };
}

// Test 1: With correct pricing (should generate all 24 hours)
console.log('\n📝 TEST 1: Full 24-hour generation with complete pricing');
const result1 = simulateGeneration({
  from: new Date('2026-01-29'),
  to: new Date('2026-01-29'),
  durations: [30, 60, 120],
  singleDayPricing: { '30': 500, '60': 900, '120': 1500 },
  targetUnits: 2,
  eveningHour: 18,
  closeHours: []
});

// Test 2: Missing some duration pricing (what might have happened)
console.log('\n\n📝 TEST 2: Generation with missing 120-min pricing');
const result2 = simulateGeneration({
  from: new Date('2026-01-29'),
  to: new Date('2026-01-29'),
  durations: [30, 60, 120],
  singleDayPricing: { '30': 500, '60': 900 }, // Missing 120
  targetUnits: 2,
  eveningHour: 18,
  closeHours: []
});

console.log('\n' + '='.repeat(60));
console.log('🎯 CONCLUSION');
console.log('='.repeat(60));
console.log('\nIf pricing is complete, generation SHOULD create all 24 hours.');
console.log('The actual database has missing hours 18-23.');
console.log('\nPossible reasons:');
console.log('  1. Frontend sent incomplete singleDayPricing');
console.log('  2. Generation hit error/exception after hour 17');
console.log('  3. Database insert failed for hours 18+');
console.log('  4. Hard limit reached mid-generation');
console.log('\n');
