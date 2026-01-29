require('dotenv').config();
const mongoose = require('mongoose');
const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');

async function comprehensiveDiagnostic() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('\n' + '='.repeat(80));
    console.log('🔍 COMPREHENSIVE SLOT DATABASE DIAGNOSTIC');
    console.log('='.repeat(80));
    
    // 1. TOTAL COUNTS
    const totalSlots = await Slot.countDocuments();
    const totalRules = await SlotRule.countDocuments();
    
    console.log('\n📊 COLLECTION TOTALS:');
    console.log(`  Slot documents:     ${totalSlots}`);
    console.log(`  SlotRule documents: ${totalRules}`);
    
    // 2. BREAKDOWN BY DATE
    console.log('\n📅 SLOTS BY DATE:');
    console.log('-'.repeat(80));
    
    const slotsByDate = await Slot.aggregate([
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$date" } },
          count: { $sum: 1 },
          minTime: { $min: "$startTime" },
          maxTime: { $max: "$startTime" }
        }
      },
      { $sort: { _id: 1 } }
    ]);
    
    slotsByDate.forEach(item => {
      const minHour = new Date(item.minTime).getHours();
      const maxHour = new Date(item.maxTime).getHours();
      console.log(`  ${item._id}: ${item.count.toString().padStart(4)} slots (${minHour}:00 - ${maxHour}:00)`);
    });
    
    // 3. DETAILED ANALYSIS FOR TODAY (2026-01-29)
    const today = new Date('2026-01-29T00:00:00Z');
    const tomorrow = new Date('2026-01-30T00:00:00Z');
    
    console.log('\n🎯 DETAILED ANALYSIS FOR 2026-01-29:');
    console.log('='.repeat(80));
    
    const todaySlots = await Slot.find({
      date: { $gte: today, $lt: tomorrow }
    }).lean();
    
    console.log(`Total slots: ${todaySlots.length}`);
    
    // 4. HOURLY BREAKDOWN FOR TODAY
    console.log('\n⏰ HOURLY BREAKDOWN:');
    console.log('-'.repeat(80));
    console.log('Hour    | Count | Sample Times                    | Price Range');
    console.log('-'.repeat(80));
    
    const hourlyData = {};
    for(let h=0; h<24; h++) hourlyData[h] = [];
    
    todaySlots.forEach(slot => {
      const hour = new Date(slot.startTime).getHours();
      hourlyData[hour].push(slot);
    });
    
    for(let h=0; h<24; h++) {
      const slots = hourlyData[h];
      const count = slots.length;
      const hourStr = String(h).padStart(2, '0') + ':00';
      
      if(count === 0) {
        console.log(`${hourStr}   | ${String(count).padStart(5)} | ${' '.repeat(31)} | ${'❌ NO SLOTS'.padEnd(15)}`);
      } else {
        const samples = slots.slice(0, 2).map(s => {
          const start = new Date(s.startTime);
          const end = new Date(s.endTime);
          return `${start.getHours()}:${String(start.getMinutes()).padStart(2,'0')}-${end.getHours()}:${String(end.getMinutes()).padStart(2,'0')}`;
        }).join(', ');
        
        const prices = [...new Set(slots.map(s => s.price))];
        const priceRange = prices.length === 1 ? `₹${prices[0]}` : `₹${Math.min(...prices)}-${Math.max(...prices)}`;
        
        console.log(`${hourStr}   | ${String(count).padStart(5)} | ${samples.padEnd(31)} | ${priceRange.padEnd(15)}`);
      }
    }
    
    // 5. EVENING HOURS FOCUS (18:00-23:59)
    console.log('\n🌆 EVENING HOURS (18:00-23:59) DETAILED VIEW:');
    console.log('='.repeat(80));
    
    const eveningSlots = todaySlots.filter(s => {
      const hour = new Date(s.startTime).getHours();
      return hour >= 18;
    });
    
    console.log(`Total evening slots: ${eveningSlots.length}`);
    
    if(eveningSlots.length > 0) {
      console.log('\nFirst 10 evening slots:');
      eveningSlots.slice(0, 10).forEach((slot, idx) => {
        const start = new Date(slot.startTime);
        const end = new Date(slot.endTime);
        console.log(`  ${idx+1}. ${start.getHours()}:${String(start.getMinutes()).padStart(2,'0')}-${end.getHours()}:${String(end.getMinutes()).padStart(2,'0')} | ₹${slot.price} | ${slot.status} | ${slot.metadata?.sport || slot.sportType}`);
      });
    } else {
      console.log('\n❌ NO EVENING SLOTS FOUND!');
      console.log('  This explains why "Set Evening Price" shows "No Changes to Save"');
      console.log('  The sync query finds 0 slots to update.');
    }
    
    // 6. CHECK SLOTRULES FOR EVENING PRICING
    console.log('\n📋 SLOTRULES WITH EVENING PRICING:');
    console.log('-'.repeat(80));
    
    const rulesWithEvening = await SlotRule.find({
      $or: [
        { 'time_ranges.start': { $gte: '18:00' } },
        { 'time_ranges.end': { $gt: '18:00' } }
      ]
    }).lean();
    
    console.log(`SlotRules with evening time ranges: ${rulesWithEvening.length}`);
    
    if(rulesWithEvening.length > 0) {
      rulesWithEvening.slice(0, 3).forEach((rule, idx) => {
        console.log(`\n  ${idx+1}. ${rule.action} | ${rule.metadata?.sport || 'no sport'}`);
        console.log(`     Price: ₹${rule.price}`);
        console.log(`     Time ranges:`, rule.time_ranges);
        console.log(`     Date: ${rule.date_start ? rule.date_start.toISOString().split('T')[0] : 'none'}`);
      });
    }
    
    // 7. COMPARISON SUMMARY
    console.log('\n📊 COMPARISON SUMMARY:');
    console.log('='.repeat(80));
    
    const daytimeSlots = todaySlots.filter(s => new Date(s.startTime).getHours() < 18).length;
    const eveningCount = eveningSlots.length;
    
    console.log(`Daytime slots (00:00-17:59):  ${daytimeSlots}`);
    console.log(`Evening slots (18:00-23:59):  ${eveningCount}`);
    console.log(`Total for today:              ${todaySlots.length}`);
    console.log(`Total in database:            ${totalSlots}`);
    console.log(`Difference (other dates):     ${totalSlots - todaySlots.length}`);
    
    // 8. CREATION TIMESTAMPS
    console.log('\n🕐 SLOT CREATION TIMES:');
    console.log('-'.repeat(80));
    
    const latestSlots = await Slot.find()
      .sort({ createdAt: -1 })
      .limit(5)
      .select('createdAt startTime price')
      .lean();
    
    console.log('Latest 5 slots created:');
    latestSlots.forEach((slot, idx) => {
      const created = new Date(slot.createdAt);
      const start = new Date(slot.startTime);
      console.log(`  ${idx+1}. Created: ${created.toISOString()} | Slot time: ${start.getHours()}:${String(start.getMinutes()).padStart(2,'0')} | ₹${slot.price}`);
    });
    
    // 9. FINAL DIAGNOSIS
    console.log('\n🎯 DIAGNOSIS:');
    console.log('='.repeat(80));
    
    if(eveningCount === 0) {
      console.log('❌ ISSUE CONFIRMED: No evening slots in database');
      console.log('   This is why Stadium View shows "No Changes to Save"');
      console.log('');
      console.log('💡 NEXT STEPS:');
      console.log('   1. Check backend generation logs for:');
      console.log('      - "Constructed slot" messages for hours 18-23');
      console.log('      - "SKIPPED" messages for evening hours');
      console.log('      - Insertion errors or duplicate errors');
      console.log('   2. If slots are constructed but not inserted:');
      console.log('      - Check for duplicate key errors (slots already exist)');
      console.log('      - Run "Reset Today" to delete old slots first');
      console.log('   3. If slots are not even constructed:');
      console.log('      - Check midnight boundary logic in slotGenerationHelper.js');
      console.log('      - Verify pricing is provided for evening hours');
    } else {
      console.log('✅ Evening slots found in database!');
      console.log(`   Count: ${eveningCount}`);
      console.log('   The sync should work correctly now.');
    }
    
    console.log('\n' + '='.repeat(80));
    
    await mongoose.connection.close();
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

comprehensiveDiagnostic();
