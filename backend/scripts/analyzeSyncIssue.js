require('dotenv').config();
const mongoose = require('mongoose');
const SlotRule = require('../models/SlotRule');
const Slot = require('../models/Slot');
const Owner = require('../models/Owner');
const TurfUnit = require('../models/TurfUnit');

async function analyzeSyncIssue() {
  try {
    console.log('🔄 Connecting to MongoDB...\n');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    const owner = await Owner.findOne({ phone: '3333333333' });
    if (!owner) {
      console.log('❌ Owner not found');
      return;
    }

    console.log(`👤 Owner: ${owner.username} (${owner.ownerId})\n`);

    const TODAY = '2026-02-04';
    const todayStart = new Date('2026-02-04T00:00:00.000Z');
    const todayEnd = new Date('2026-02-05T00:00:00.000Z');

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🔍 SYNC ISSUE ANALYSIS');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    // Check SlotRules
    console.log('📋 SLOT RULES COLLECTION:');
    console.log('───────────────────────────────────────────────────────────────────────────');
    
    const allRules = await SlotRule.find({
      owner: owner._id,
      'metadata.date': TODAY
    }).lean();

    console.log(`Total: ${allRules.length} rules\n`);

    if (allRules.length > 0) {
      const byCategory = {};
      const byAction = {};
      
      allRules.forEach(r => {
        const cat = r.metadata?.category || 'unknown';
        const action = r.action || 'unknown';
        byCategory[cat] = (byCategory[cat] || 0) + 1;
        byAction[action] = (byAction[action] || 0) + 1;
      });

      console.log('By Category:', byCategory);
      console.log('By Action:', byAction);

      console.log('\nDetailed Rules:');
      allRules.forEach((r, i) => {
        const cat = r.metadata?.category || 'unknown';
        const sport = r.metadata?.sport || 'unknown';
        const ranges = r.time_ranges?.length || 0;
        const price = r.price ? `₹${r.price}` : 'N/A';
        const unit = r.unit ? r.unit.toString().slice(-4) : 'global';
        console.log(`  ${i + 1}. ${cat.padEnd(10)} | ${r.action.padEnd(5)} | ${price.padEnd(10)} | ${sport.padEnd(10)} | Unit:${unit} | ${ranges} ranges`);
        
        if (r.time_ranges && r.time_ranges.length > 0) {
          console.log(`      Time ranges: ${r.time_ranges.slice(0, 2).map(tr => `${tr.start}-${tr.end}`).join(', ')}${r.time_ranges.length > 2 ? '...' : ''}`);
        }
      });
    }

    // Check Slots
    console.log('\n🎰 SLOTS COLLECTION:');
    console.log('───────────────────────────────────────────────────────────────────────────');
    
    const allSlots = await Slot.find({
      owner: owner._id,
      date: { $gte: todayStart, $lt: todayEnd }
    }).lean();

    console.log(`Total: ${allSlots.length} slots\n`);

    if (allSlots.length > 0) {
      const byStatus = {};
      const byPrice = {};
      
      allSlots.forEach(s => {
        const status = s.status || 'unknown';
        const price = s.price || 0;
        byStatus[status] = (byStatus[status] || 0) + 1;
        byPrice[`₹${price}`] = (byPrice[`₹${price}`] || 0) + 1;
      });

      console.log('By Status:', byStatus);
      console.log('By Price:', byPrice);

      console.log('\nSample Slots (first 10):');
      allSlots.slice(0, 10).forEach((s, i) => {
        const time = new Date(s.startTime).toISOString().slice(11, 16);
        const status = s.status;
        const price = s.price ? `₹${s.price}` : '₹0';
        const unit = s.unit ? s.unit.toString().slice(-4) : 'N/A';
        console.log(`  ${i + 1}. ${time} | ${status.padEnd(10)} | ${price.padEnd(8)} | Unit:${unit}`);
      });
    }

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('⚠️  SYNC VERIFICATION');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    // Expected vs Actual
    const hasCloseRules = allRules.some(r => r.action === 'CLOSE');
    const hasClosedSlots = allSlots.some(s => s.status === 'closed');
    
    const hasEveningRules = allRules.some(r => r.metadata?.category === 'evening' && r.action === 'PRICE');
    const hasEveningPriceSlots = allSlots.some(s => s.price === 1200);

    console.log('CLOSE Rules vs Closed Slots:');
    console.log(`  SlotRules: ${hasCloseRules ? '✅ Has CLOSE rules' : '❌ No CLOSE rules'}`);
    console.log(`  Slots: ${hasClosedSlots ? '✅ Has closed slots' : '❌ No closed slots'}`);
    console.log(`  Sync Status: ${hasCloseRules === hasClosedSlots ? '✅ SYNCED' : '❌ OUT OF SYNC'}`);

    console.log('\nEvening Price (₹1200) Rules vs Slots:');
    console.log(`  SlotRules: ${hasEveningRules ? '✅ Has evening ₹1200 rules' : '❌ No evening rules'}`);
    console.log(`  Slots: ${hasEveningPriceSlots ? '✅ Has ₹1200 slots' : '❌ No ₹1200 slots'}`);
    console.log(`  Sync Status: ${hasEveningRules === hasEveningPriceSlots ? '✅ SYNCED' : '❌ OUT OF SYNC'}`);

    if (!hasClosedSlots && hasCloseRules) {
      console.log('\n🔴 CRITICAL: SlotRules have CLOSE actions but Slots are not closed!');
      console.log('   This means sync failed or didn\'t run!');
    }

    if (!hasEveningPriceSlots && hasEveningRules) {
      console.log('\n🔴 CRITICAL: SlotRules have evening ₹1200 but Slots don\'t have ₹1200 price!');
      console.log('   This means sync failed or didn\'t run!');
    }

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    await mongoose.disconnect();
  } catch (error) {
    console.error('❌ Analysis error:', error);
    process.exit(1);
  }
}

analyzeSyncIssue();
