const mongoose = require('mongoose');
const SlotRule = require('../models/SlotRule');
const Slot = require('../models/Slot');
const TurfUnit = require('../models/TurfUnit');

async function comprehensiveVerification() {
  try {
    await mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db');
    console.log('\n🔍 ========== COMPREHENSIVE CATEGORY & TIMEZONE VERIFICATION ==========\n');

    // Get basketball rules for Feb 3
    const rules = await SlotRule.find({
      date_start: { $gte: new Date('2026-02-03'), $lt: new Date('2026-02-04') }
    }).populate('unit', 'name sport').lean();

    console.log(`📋 Total rules for Feb 3: ${rules.length}\n`);

    // Analyze each rule
    rules.forEach((rule, idx) => {
      console.log(`\n📌 Rule ${idx + 1}/${rules.length}:`);
      console.log(`   ID: ${rule._id}`);
      console.log(`   Unit: ${rule.unit?.name || 'NO UNIT'} (${rule.unit?.sport || 'NO SPORT'})`);
      console.log(`   Action: ${rule.action}`);
      console.log(`   Category: ${rule.metadata?.category || 'none'}`);
      console.log(`   Sport: ${rule.metadata?.sport || 'none'}`);
      
      if (rule.time_ranges && rule.time_ranges.length > 0) {
        console.log(`   Time ranges (${rule.time_ranges.length}):`);
        rule.time_ranges.forEach((range, ridx) => {
          // Parse HH:MM format
          const [startH, startM] = range.start.split(':').map(Number);
          const [endH, endM] = range.end.split(':').map(Number);
          
          // Convert UTC to IST
          const offset = -330; // IST is UTC+5:30
          const startUtcMin = startH * 60 + startM;
          const endUtcMin = endH * 60 + endM;
          
          const startIstMin = startUtcMin - offset;
          const endIstMin = endUtcMin - offset;
          
          const startIstNorm = ((startIstMin % 1440) + 1440) % 1440;
          const endIstNorm = ((endIstMin % 1440) + 1440) % 1440;
          
          const istStartH = Math.floor(startIstNorm / 60);
          const istStartM = startIstNorm % 60;
          const istEndH = Math.floor(endIstNorm / 60);
          const istEndM = endIstNorm % 60;
          
          console.log(`     ${ridx + 1}. UTC ${range.start}-${range.end} → IST ${String(istStartH).padStart(2,'0')}:${String(istStartM).padStart(2,'0')}-${String(istEndH).padStart(2,'0')}:${String(istEndM).padStart(2,'0')}`);
        });
      }
    });

    // Now check actual slots by category
    console.log('\n\n🎯 ========== SLOT VERIFICATION BY CATEGORY ==========\n');
    
    const allSlots = await Slot.find({
      date: { $gte: new Date('2026-02-03'), $lt: new Date('2026-02-04') },
      sportType: 'basketball'
    }).select('category status startTime unit').lean();
    
    console.log(`📊 Total basketball slots: ${allSlots.length}\n`);
    
    // Group by category and status
    const categoryStats = {};
    allSlots.forEach(slot => {
      const cat = slot.category || 'undefined';
      if (!categoryStats[cat]) {
        categoryStats[cat] = { available: 0, closed: 0, total: 0 };
      }
      categoryStats[cat][slot.status] = (categoryStats[cat][slot.status] || 0) + 1;
      categoryStats[cat].total++;
    });
    
    console.log('Category breakdown:');
    Object.entries(categoryStats).forEach(([cat, stats]) => {
      console.log(`\n  ${cat}:`);
      console.log(`    Total: ${stats.total}`);
      console.log(`    Available: ${stats.available || 0}`);
      console.log(`    Closed: ${stats.closed || 0}`);
    });

    // Check offpeak slots specifically
    console.log('\n\n🌙 ========== OFFPEAK SLOTS DETAILED CHECK ==========\n');
    
    const offpeakSlots = await Slot.find({
      date: { $gte: new Date('2026-02-03'), $lt: new Date('2026-02-04') },
      sportType: 'basketball',
      category: 'offpeak'
    }).select('startTime status').sort('startTime').lean();
    
    console.log(`Total offpeak slots: ${offpeakSlots.length}`);
    
    if (offpeakSlots.length > 0) {
      const first = offpeakSlots[0];
      const last = offpeakSlots[offpeakSlots.length - 1];
      
      const firstStart = new Date(first.startTime);
      const lastStart = new Date(last.startTime);
      
      // UTC to IST
      const offset = 330;
      const firstUtcMin = firstStart.getUTCHours() * 60 + firstStart.getUTCMinutes();
      const lastUtcMin = lastStart.getUTCHours() * 60 + lastStart.getUTCMinutes();
      
      const firstIstMin = (firstUtcMin + offset) % 1440;
      const lastIstMin = (lastUtcMin + offset) % 1440;
      
      const firstIstH = Math.floor(firstIstMin / 60);
      const lastIstH = Math.floor(lastIstMin / 60);
      const firstIstM = firstIstMin % 60;
      const lastIstM = lastIstMin % 60;
      
      console.log(`\nFirst offpeak slot: IST ${String(firstIstH).padStart(2,'0')}:${String(firstIstM).padStart(2,'0')}`);
      console.log(`Last offpeak slot: IST ${String(lastIstH).padStart(2,'0')}:${String(lastIstM).padStart(2,'0')}`);
      console.log(`Expected range: IST 01:00 - 05:30 (last slot start)`);
      
      // Count by status
      const closedOffpeak = offpeakSlots.filter(s => s.status === 'closed').length;
      console.log(`\nClosed offpeak slots: ${closedOffpeak}/${offpeakSlots.length}`);
    }

    console.log('\n\n✅ Verification complete!\n');
    
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err);
    process.exit(1);
  }
}

comprehensiveVerification();
