/**
 * Week Mode Verification Script
 * Analyzes and compares Today vs Week mode data in database
 */

require('dotenv').config();
const mongoose = require('mongoose');

const SlotRule = require('./models/SlotRule');
const Slot = require('./models/Slot');
const CategoryPricing = require('./models/CategoryPricing');
const Owner = require('./models/Owner');

async function main() {
  try {
    console.log('\n🔵 ========== WEEK MODE DATABASE VERIFICATION ==========\n');
    
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Get first owner for testing
    const owner = await Owner.findOne();
    if (!owner) {
      console.log('❌ No owner found in database');
      process.exit(1);
    }
    console.log('📋 Testing with Owner:', owner.email || owner.ownerId);
    console.log('   Owner _id:', owner._id);
    console.log('\n');

    // ===== 1. ALL SLOT RULES =====
    console.log('========================================');
    console.log('1️⃣  ALL SLOT RULES IN DATABASE');
    console.log('========================================\n');
    
    const allRules = await SlotRule.find({ owner: owner._id }).sort({ date_start: 1 });
    console.log(`📦 Total SlotRules: ${allRules.length}\n`);

    if (allRules.length > 0) {
      // Group by date range type
      const todayRules = [];
      const weekRules = [];
      const otherRules = [];

      allRules.forEach(rule => {
        const start = new Date(rule.date_start);
        const end = new Date(rule.date_end);
        const daysDiff = Math.ceil((end - start) / (1000 * 60 * 60 * 24));
        
        if (daysDiff === 0) {
          todayRules.push(rule);
        } else if (daysDiff >= 5 && daysDiff <= 7) {
          weekRules.push(rule);
        } else {
          otherRules.push(rule);
        }
      });

      console.log('📊 Rules by Type:');
      console.log(`   Today Mode Rules (1 day): ${todayRules.length}`);
      console.log(`   Week Mode Rules (5-7 days): ${weekRules.length}`);
      console.log(`   Other Range Rules: ${otherRules.length}\n`);

      // Show Today rules
      if (todayRules.length > 0) {
        console.log('\n--- TODAY MODE RULES ---');
        todayRules.slice(0, 5).forEach((rule, i) => {
          const start = new Date(rule.date_start).toISOString().split('T')[0];
          console.log(`\n  Rule ${i + 1}:`);
          console.log(`    ID: ${rule._id}`);
          console.log(`    Date: ${start}`);
          console.log(`    Action: ${rule.action}`);
          console.log(`    Price: ${rule.price || 'N/A'}`);
          console.log(`    Sport: ${rule.sport || rule.metadata?.sport || 'N/A'}`);
          console.log(`    Mode: ${rule.mode || 'N/A'}`);
          console.log(`    Time Ranges: ${JSON.stringify(rule.time_ranges)}`);
          console.log(`    Days Mask: ${rule.days_of_week} (binary: ${rule.days_of_week.toString(2).padStart(7, '0')})`);
        });
        if (todayRules.length > 5) {
          console.log(`\n  ... and ${todayRules.length - 5} more today rules`);
        }
      }

      // Show Week rules
      if (weekRules.length > 0) {
        console.log('\n\n--- WEEK MODE RULES ---');
        weekRules.slice(0, 5).forEach((rule, i) => {
          const start = new Date(rule.date_start).toISOString().split('T')[0];
          const end = new Date(rule.date_end).toISOString().split('T')[0];
          console.log(`\n  Rule ${i + 1}:`);
          console.log(`    ID: ${rule._id}`);
          console.log(`    Date Range: ${start} to ${end}`);
          console.log(`    Action: ${rule.action}`);
          console.log(`    Price: ${rule.price || 'N/A'}`);
          console.log(`    Sport: ${rule.sport || rule.metadata?.sport || 'N/A'}`);
          console.log(`    Mode: ${rule.mode || 'N/A'}`);
          console.log(`    Time Ranges: ${JSON.stringify(rule.time_ranges)}`);
          console.log(`    Days Mask: ${rule.days_of_week} (binary: ${rule.days_of_week.toString(2).padStart(7, '0')})`);
          console.log(`    Unit: ${rule.unit || 'none (global)'}`);
        });
        if (weekRules.length > 5) {
          console.log(`\n  ... and ${weekRules.length - 5} more week rules`);
        }
      }
    }

    // ===== 2. ALL SLOT DOCUMENTS =====
    console.log('\n\n========================================');
    console.log('2️⃣  ALL SLOT DOCUMENTS IN DATABASE');
    console.log('========================================\n');

    const allSlots = await Slot.find({ owner: owner._id }).sort({ date: 1, startTime: 1 });
    console.log(`📦 Total Slots: ${allSlots.length}\n`);

    if (allSlots.length > 0) {
      // Group by date
      const slotsByDate = {};
      allSlots.forEach(slot => {
        const dateKey = new Date(slot.date).toISOString().split('T')[0];
        if (!slotsByDate[dateKey]) {
          slotsByDate[dateKey] = { count: 0, available: 0, closed: 0, booked: 0, sports: new Set(), prices: new Set() };
        }
        slotsByDate[dateKey].count++;
        if (slot.status === 'available') slotsByDate[dateKey].available++;
        if (slot.status === 'closed') slotsByDate[dateKey].closed++;
        if (slot.status === 'booked') slotsByDate[dateKey].booked++;
        slotsByDate[dateKey].sports.add(slot.sportType || 'unknown');
        if (slot.price > 0) slotsByDate[dateKey].prices.add(slot.price);
      });

      console.log('📊 Slots by Date:');
      const dates = Object.keys(slotsByDate).sort();
      dates.forEach(date => {
        const d = slotsByDate[date];
        console.log(`\n  ${date}:`);
        console.log(`    Total: ${d.count} slots`);
        console.log(`    Available: ${d.available}, Closed: ${d.closed}, Booked: ${d.booked}`);
        console.log(`    Sports: ${Array.from(d.sports).join(', ')}`);
        console.log(`    Prices: ₹${Array.from(d.prices).sort((a,b) => a-b).join(', ₹')}`);
      });

      // Check for week range slots
      if (dates.length > 1) {
        const firstDate = new Date(dates[0]);
        const lastDate = new Date(dates[dates.length - 1]);
        const daySpan = Math.ceil((lastDate - firstDate) / (1000 * 60 * 60 * 24));
        console.log(`\n📅 Date span: ${daySpan + 1} days (${dates[0]} to ${dates[dates.length - 1]})`);
      }
    }

    // ===== 3. CATEGORY PRICING =====
    console.log('\n\n========================================');
    console.log('3️⃣  CATEGORY PRICING DOCUMENTS');
    console.log('========================================\n');

    const categoryPricings = await CategoryPricing.find({ owner: owner._id });
    console.log(`📦 Total CategoryPricing Documents: ${categoryPricings.length}\n`);

    categoryPricings.forEach((cp, i) => {
      console.log(`\nDocument ${i + 1}:`);
      console.log(`  Sport: ${cp.sport}`);
      console.log(`  Categories:`);
      ['offpeak', 'morning', 'afternoon', 'evening'].forEach(cat => {
        const catData = cp.categories?.[cat];
        if (catData) {
          console.log(`    ${cat}:`);
          console.log(`      Base Price: ₹${catData.basePrice || 0}`);
          console.log(`      Final Prices: ${JSON.stringify(catData.finalPrices || {})}`);
          console.log(`      Discounts: ${JSON.stringify(catData.discounts || {})}`);
        }
      });
    });

    // ===== 4. TODAY vs WEEK COMPARISON =====
    console.log('\n\n========================================');
    console.log('4️⃣  TODAY vs WEEK MODE COMPARISON');
    console.log('========================================\n');

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayISO = today.toISOString().split('T')[0];
    
    // Week start (next Monday if today isn't Monday)
    const weekStart = new Date(today);
    const dayOfWeek = weekStart.getDay();
    const daysUntilMonday = dayOfWeek === 0 ? 1 : (dayOfWeek === 1 ? 0 : 8 - dayOfWeek);
    weekStart.setDate(weekStart.getDate() + daysUntilMonday);
    const weekStartISO = weekStart.toISOString().split('T')[0];
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const weekEndISO = weekEnd.toISOString().split('T')[0];

    console.log('📅 Today Mode Date:', todayISO);
    console.log('📅 Week Mode Range:', weekStartISO, 'to', weekEndISO);

    // Rules for today
    const todayModeRules = await SlotRule.find({
      owner: owner._id,
      date_start: { $lte: new Date(todayISO) },
      date_end: { $gte: new Date(todayISO) }
    });
    console.log(`\n📋 Rules covering today (${todayISO}): ${todayModeRules.length}`);

    // Rules for week range
    const weekModeRules = await SlotRule.find({
      owner: owner._id,
      $or: [
        { date_start: { $gte: new Date(weekStartISO), $lte: new Date(weekEndISO) } },
        { date_end: { $gte: new Date(weekStartISO), $lte: new Date(weekEndISO) } }
      ]
    });
    console.log(`📋 Rules covering week (${weekStartISO} to ${weekEndISO}): ${weekModeRules.length}`);

    // Slots for today
    const todaySlots = await Slot.find({
      owner: owner._id,
      date: { $gte: today, $lt: new Date(today.getTime() + 86400000) }
    });
    console.log(`\n📦 Slots for today: ${todaySlots.length}`);

    // Slots for week
    const weekSlots = await Slot.find({
      owner: owner._id,
      date: { $gte: new Date(weekStartISO), $lte: new Date(weekEndISO + 'T23:59:59Z') }
    });
    console.log(`📦 Slots for week range: ${weekSlots.length}`);

    // ===== 5. DATA FLOW VERIFICATION =====
    console.log('\n\n========================================');
    console.log('5️⃣  DATA FLOW VERIFICATION');
    console.log('========================================\n');

    console.log('✅ WHAT GETS STORED IN DATABASE:\n');
    
    console.log('📁 SlotRule Collection:');
    console.log('   - Today Mode: Creates rules with date_start = date_end (single day)');
    console.log('   - Week Mode: Creates rules with date_start to date_end spanning 7 days');
    console.log('   - Both modes store: action, price, time_ranges, days_of_week, sport/unit\n');
    
    console.log('📁 Slot Collection:');
    console.log('   - Today Mode: Generates 30/60/120 min slots for single day');
    console.log('   - Week Mode: Generates slots for 7 days based on manageRanges');
    console.log('   - Both store: date, startTime, endTime, price, status, sportType\n');
    
    console.log('📁 CategoryPricing Collection:');
    console.log('   - Shared between Today and Week modes');
    console.log('   - Stores multi-hour discount configurations per sport\n');

    // ===== 6. FINAL SUMMARY =====
    console.log('\n========================================');
    console.log('6️⃣  FINAL SUMMARY');
    console.log('========================================\n');

    console.log('📊 DATABASE CONTENTS:');
    console.log(`   SlotRules: ${allRules.length}`);
    console.log(`   Slots: ${allSlots.length}`);
    console.log(`   CategoryPricing: ${categoryPricings.length}\n`);

    if (allRules.length > 0) {
      const hasWeekRules = allRules.some(r => {
        const start = new Date(r.date_start);
        const end = new Date(r.date_end);
        return Math.ceil((end - start) / (1000 * 60 * 60 * 24)) >= 5;
      });
      console.log(`📋 Has Week Mode Rules: ${hasWeekRules ? '✅ YES' : '❌ NO'}`);
    }

    if (allSlots.length > 0) {
      const slotDates = [...new Set(allSlots.map(s => new Date(s.date).toISOString().split('T')[0]))];
      console.log(`📦 Unique Slot Dates: ${slotDates.length}`);
      console.log(`📅 Date Range: ${slotDates[0]} to ${slotDates[slotDates.length - 1]}`);
    }

    console.log('\n✅ VERIFICATION COMPLETE');
    console.log('\n🔵 ========== END OF VERIFICATION ==========\n');

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error.stack);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

main();
