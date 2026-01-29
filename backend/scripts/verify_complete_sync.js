const mongoose = require('mongoose');
require('dotenv').config();

mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const Slot = require('../models/Slot');
  const SlotRule = require('../models/SlotRule');
  
  console.log('\n🔍 ========== COMPLETE SYNC VERIFICATION ==========\n');
  
  const date = new Date('2026-01-29T00:00:00.000Z');
  const dateEnd = new Date('2026-01-30T00:00:00.000Z');
  
  // Get all rules for Jan 29
  const rules = await SlotRule.find({
    date_start: { $lte: date },
    date_end: { $gte: date },
    'metadata.sport': 'badminton'
  }).lean();
  
  // Get all slots for Jan 29
  const slots = await Slot.find({
    date: { $gte: date, $lt: dateEnd },
    sportType: 'badminton'
  }).sort({ startTime: 1, unit: 1 }).lean();
  
  console.log('📋 SLOT RULES CREATED:', rules.length);
  console.log('═══════════════════════════════════════\n');
  
  if (rules.length > 0) {
    rules.forEach((r, idx) => {
      console.log(`Rule #${idx + 1}:`);
      console.log(`  Action: ${r.action}`);
      console.log(`  Category: ${r.metadata?.category || 'none'}`);
      console.log(`  Price: ${r.price || 'N/A'}`);
      console.log(`  Time Ranges: ${r.time_ranges?.map(tr => `${tr.start}-${tr.end}`).join(', ') || 'all'}`);
      console.log(`  Units: ${r.unit ? 'specific unit' : 'all units'}`);
      console.log('');
    });
  } else {
    console.log('  ❌ NO RULES FOUND!\n');
  }
  
  console.log('💾 SLOT DATABASE:', slots.length, 'slots');
  console.log('═══════════════════════════════════════\n');
  
  if (slots.length === 0) {
    console.log('  ❌ NO SLOTS GENERATED!\n');
    process.exit(0);
  }
  
  // Group by category
  const byCategory = {};
  slots.forEach(s => {
    const cat = s.category || 'none';
    if (!byCategory[cat]) byCategory[cat] = [];
    byCategory[cat].push(s);
  });
  
  console.log('📊 SLOTS BY CATEGORY:');
  console.log('═══════════════════════════════════════\n');
  
  Object.keys(byCategory).sort().forEach(cat => {
    const catSlots = byCategory[cat];
    const prices = [...new Set(catSlots.map(s => s.price))];
    const statuses = [...new Set(catSlots.map(s => s.status))];
    const timeRange = catSlots.length > 0 ? 
      `${new Date(catSlots[0].startTime).toISOString().substr(11, 5)} - ${new Date(catSlots[catSlots.length - 1].endTime).toISOString().substr(11, 5)}` : 
      'N/A';
    
    console.log(`${cat.toUpperCase()}:`);
    console.log(`  Count: ${catSlots.length} slots`);
    console.log(`  Time Range: ${timeRange}`);
    console.log(`  Prices: ₹${prices.join(', ₹')}`);
    console.log(`  Status: ${statuses.join(', ')}`);
    console.log('');
  });
  
  // Verify category integrity
  console.log('🔍 CATEGORY INTEGRITY CHECK:');
  console.log('═══════════════════════════════════════\n');
  
  const categoryIssues = [];
  
  // Check offpeak (1AM-6AM)
  const offpeakSlots = slots.filter(s => {
    const hour = new Date(s.startTime).getUTCHours();
    return hour >= 1 && hour < 6;
  });
  const wrongOffpeak = offpeakSlots.filter(s => s.category !== 'offpeak');
  if (wrongOffpeak.length > 0) {
    categoryIssues.push(`❌ ${wrongOffpeak.length} slots in offpeak hours have wrong category`);
  } else {
    console.log(`✅ Offpeak (1-6AM): ${offpeakSlots.length} slots with correct category`);
  }
  
  // Check morning (6AM-12PM)
  const morningSlots = slots.filter(s => {
    const hour = new Date(s.startTime).getUTCHours();
    return hour >= 6 && hour < 12;
  });
  const wrongMorning = morningSlots.filter(s => s.category !== 'morning');
  if (wrongMorning.length > 0) {
    categoryIssues.push(`❌ ${wrongMorning.length} slots in morning hours have wrong category`);
  } else {
    console.log(`✅ Morning (6AM-12PM): ${morningSlots.length} slots with correct category`);
  }
  
  // Check afternoon (12PM-6PM)
  const afternoonSlots = slots.filter(s => {
    const hour = new Date(s.startTime).getUTCHours();
    return hour >= 12 && hour < 18;
  });
  const wrongAfternoon = afternoonSlots.filter(s => s.category !== 'afternoon');
  if (wrongAfternoon.length > 0) {
    categoryIssues.push(`❌ ${wrongAfternoon.length} slots in afternoon hours have wrong category`);
  } else {
    console.log(`✅ Afternoon (12PM-6PM): ${afternoonSlots.length} slots with correct category`);
  }
  
  // Check evening (6PM-12AM)
  const eveningSlots = slots.filter(s => {
    const hour = new Date(s.startTime).getUTCHours();
    return hour >= 18 && hour < 24;
  });
  const wrongEvening = eveningSlots.filter(s => s.category !== 'evening');
  if (wrongEvening.length > 0) {
    categoryIssues.push(`❌ ${wrongEvening.length} slots in evening hours have wrong category`);
  } else {
    console.log(`✅ Evening (6PM-12AM): ${eveningSlots.length} slots with correct category`);
  }
  
  console.log('');
  
  // Verify rule application
  console.log('🎯 RULE APPLICATION VERIFICATION:');
  console.log('═══════════════════════════════════════\n');
  
  rules.forEach((rule, idx) => {
    const ruleCategory = rule.metadata?.category;
    console.log(`Rule #${idx + 1} (${rule.action}, category: ${ruleCategory}):`);
    
    if (rule.action === 'CLOSE') {
      // Check if slots in time ranges are closed
      const shouldBeClosed = slots.filter(s => {
        if (ruleCategory && ruleCategory !== 'base' && s.category !== ruleCategory) return false;
        
        // Check if slot falls in any time range
        const slotHour = new Date(s.startTime).getUTCHours();
        const slotMin = new Date(s.startTime).getUTCMinutes();
        
        return rule.time_ranges?.some(tr => {
          const [startH, startM] = tr.start.split(':').map(Number);
          const [endH, endM] = tr.end.split(':').map(Number);
          
          const slotTotalMin = slotHour * 60 + slotMin;
          const rangeStartMin = startH * 60 + startM;
          const rangeEndMin = endH * 60 + endM;
          
          return slotTotalMin >= rangeStartMin && slotTotalMin < rangeEndMin;
        });
      });
      
      const actuallyClosed = shouldBeClosed.filter(s => s.status === 'closed');
      const notClosed = shouldBeClosed.filter(s => s.status !== 'closed');
      
      console.log(`  ✅ ${actuallyClosed.length} slots correctly closed`);
      if (notClosed.length > 0) {
        console.log(`  ❌ ${notClosed.length} slots should be closed but aren't`);
      }
      
    } else if (rule.action === 'PRICE') {
      // Check if slots in time ranges have correct price
      const shouldHavePrice = slots.filter(s => {
        if (ruleCategory && ruleCategory !== 'base' && s.category !== ruleCategory) return false;
        
        const slotHour = new Date(s.startTime).getUTCHours();
        const slotMin = new Date(s.startTime).getUTCMinutes();
        
        return rule.time_ranges?.some(tr => {
          const [startH, startM] = tr.start.split(':').map(Number);
          const [endH, endM] = tr.end.split(':').map(Number);
          
          const slotTotalMin = slotHour * 60 + slotMin;
          const rangeStartMin = startH * 60 + startM;
          const rangeEndMin = endH * 60 + endM;
          
          return slotTotalMin >= rangeStartMin && slotTotalMin < rangeEndMin;
        });
      });
      
      const correctPrice = shouldHavePrice.filter(s => s.price === rule.price);
      const wrongPrice = shouldHavePrice.filter(s => s.price !== rule.price);
      
      console.log(`  ✅ ${correctPrice.length} slots have correct price ₹${rule.price}`);
      if (wrongPrice.length > 0) {
        console.log(`  ❌ ${wrongPrice.length} slots have wrong price`);
        const uniqueWrong = [...new Set(wrongPrice.map(s => s.price))];
        console.log(`     Found prices: ₹${uniqueWrong.join(', ₹')}`);
      }
    }
    console.log('');
  });
  
  // Final summary
  console.log('📝 FINAL VERDICT:');
  console.log('═══════════════════════════════════════\n');
  
  if (categoryIssues.length === 0) {
    console.log('✅ All categories are correctly assigned');
  } else {
    categoryIssues.forEach(issue => console.log(issue));
  }
  
  console.log(`✅ ${rules.length} rules created`);
  console.log(`✅ ${slots.length} slots generated`);
  
  const uniqueCategories = [...new Set(slots.map(s => s.category))].filter(Boolean);
  console.log(`✅ ${uniqueCategories.length} time-based categories: ${uniqueCategories.join(', ')}`);
  
  const closedCount = slots.filter(s => s.status === 'closed').length;
  const availableCount = slots.filter(s => s.status === 'available').length;
  console.log(`✅ ${availableCount} available, ${closedCount} closed`);
  
  const uniquePrices = [...new Set(slots.map(s => s.price))].sort((a, b) => a - b);
  console.log(`✅ Price range: ₹${uniquePrices.join(', ₹')}`);
  
  console.log('\n🎉 SYNC VERIFICATION COMPLETE!\n');
  
  process.exit(0);
}).catch(e => {
  console.error('Error:', e);
  process.exit(1);
});
