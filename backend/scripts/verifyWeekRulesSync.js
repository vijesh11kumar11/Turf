/**
 * Verify Week Mode Rules and Slots Sync
 * Run: node scripts/verifyWeekRulesSync.js
 */
require('dotenv').config();
const mongoose = require('mongoose');

async function main() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    const SlotRule = require('../models/SlotRule');
    const Slot = require('../models/Slot');
    const Owner = require('../models/Owner');

    // Find an owner to scope the queries
    const owner = await Owner.findOne({ phone: '3333333333' });
    if (!owner) {
      console.log('❌ Test owner not found');
      return;
    }
    console.log('👤 Owner:', owner.username, '- ID:', owner._id);

    // Week range we're testing
    const weekStart = new Date('2025-02-10');
    const weekEnd = new Date('2025-02-16');
    
    console.log('\n📅 Week Range: 2025-02-10 to 2025-02-16');
    console.log('='.repeat(60));

    // 1. Check ALL slot rules for this owner
    console.log('\n🔍 ALL SLOT RULES FOR THIS OWNER:');
    const allRules = await SlotRule.find({ owner: owner._id }).sort({ createdAt: -1 });
    console.log(`   Total rules: ${allRules.length}`);
    
    allRules.forEach((rule, idx) => {
      const dateStart = new Date(rule.date_start).toISOString().split('T')[0];
      const dateEnd = new Date(rule.date_end).toISOString().split('T')[0];
      console.log(`   ${idx+1}. ID: ${rule._id}`);
      console.log(`      Action: ${rule.action} | Price: ${rule.price || '-'} | Mode: ${rule.mode || 'custom'}`);
      console.log(`      Dates: ${dateStart} → ${dateEnd}`);
      console.log(`      Unit: ${rule.unit || 'global'}`);
      console.log(`      Time Ranges: ${JSON.stringify(rule.time_ranges)}`);
      console.log('');
    });

    // 2. Check rules specifically for the week range
    console.log('\n🔍 RULES OVERLAPPING WEEK 2025-02-10 to 2025-02-16:');
    const weekRules = await SlotRule.find({
      owner: owner._id,
      $or: [
        // Rules that start within the week
        { date_start: { $gte: weekStart, $lte: weekEnd } },
        // Rules that end within the week
        { date_end: { $gte: weekStart, $lte: weekEnd } },
        // Rules that span the entire week
        { date_start: { $lte: weekStart }, date_end: { $gte: weekEnd } }
      ]
    });
    console.log(`   Found: ${weekRules.length} rules`);
    
    weekRules.forEach((rule, idx) => {
      const dateStart = new Date(rule.date_start).toISOString().split('T')[0];
      const dateEnd = new Date(rule.date_end).toISOString().split('T')[0];
      console.log(`   ${idx+1}. ${rule._id} - ${rule.action} ${rule.price ? `₹${rule.price}` : ''}`);
      console.log(`      Mode: ${rule.mode || 'custom'} | Unit: ${rule.unit}`);
      console.log(`      Dates: ${dateStart} → ${dateEnd}`);
      console.log(`      Time Ranges: ${JSON.stringify(rule.time_ranges)}`);
    });

    // 3. Check rules with mode='week'
    console.log('\n🔍 RULES WITH mode=\'week\':');
    const modeWeekRules = await SlotRule.find({ owner: owner._id, mode: 'week' });
    console.log(`   Found: ${modeWeekRules.length} rules`);
    
    modeWeekRules.forEach((rule, idx) => {
      const dateStart = new Date(rule.date_start).toISOString().split('T')[0];
      const dateEnd = new Date(rule.date_end).toISOString().split('T')[0];
      console.log(`   ${idx+1}. ${rule._id} - ${rule.action} ${rule.price ? `₹${rule.price}` : ''}`);
      console.log(`      Unit: ${rule.unit} | Dates: ${dateStart} → ${dateEnd}`);
      console.log(`      Time Ranges: ${JSON.stringify(rule.time_ranges)}`);
    });

    // 4. Check rules with mode='today'
    console.log('\n🔍 RULES WITH mode=\'today\':');
    const modeTodayRules = await SlotRule.find({ owner: owner._id, mode: 'today' });
    console.log(`   Found: ${modeTodayRules.length} rules`);

    // 5. Check Slot documents for the week range
    console.log('\n🔍 SLOT DOCUMENTS FOR WEEK 2025-02-10 to 2025-02-16:');
    const weekSlots = await Slot.find({
      owner: owner._id,
      date: { $gte: weekStart, $lt: new Date('2025-02-17') }
    });
    console.log(`   Total slots: ${weekSlots.length}`);
    
    // Group by date and price
    const byDate = {};
    weekSlots.forEach(slot => {
      const dateStr = new Date(slot.date).toISOString().split('T')[0];
      if (!byDate[dateStr]) byDate[dateStr] = { count: 0, prices: new Set() };
      byDate[dateStr].count++;
      if (slot.price) byDate[dateStr].prices.add(slot.price);
    });
    
    Object.entries(byDate).forEach(([date, info]) => {
      console.log(`   ${date}: ${info.count} slots, prices: ${[...info.prices].join(', ') || 'none'}`);
    });

    // 6. Summary
    console.log('\n' + '='.repeat(60));
    console.log('📊 SUMMARY:');
    console.log(`   Total rules: ${allRules.length}`);
    console.log(`   Week-overlapping rules: ${weekRules.length}`);
    console.log(`   mode='week' rules: ${modeWeekRules.length}`);
    console.log(`   mode='today' rules: ${modeTodayRules.length}`);
    console.log(`   Week slot documents: ${weekSlots.length}`);

    // 7. Basketball-specific check
    console.log('\n🏀 BASKETBALL RULES CHECK:');
    const basketballUnits = ['6978a17084259f3febde9cda', '6978a17084259f3febde9cdc']; // Court 1 & 2 IDs from logs
    const basketballRules = allRules.filter(r => basketballUnits.includes(String(r.unit)));
    console.log(`   Basketball unit rules: ${basketballRules.length}`);
    
    basketballRules.forEach((rule, idx) => {
      const dateStart = new Date(rule.date_start).toISOString().split('T')[0];
      const dateEnd = new Date(rule.date_end).toISOString().split('T')[0];
      console.log(`   ${idx+1}. ${rule.action} ${rule.price ? `₹${rule.price}` : ''} (${rule.mode || 'custom'})`);
      console.log(`      ${dateStart} → ${dateEnd} | Unit: ${rule.unit}`);
    });

  } catch (err) {
    console.error('❌ Error:', err);
  } finally {
    await mongoose.disconnect();
    console.log('\n✅ Disconnected from MongoDB');
  }
}

main();
