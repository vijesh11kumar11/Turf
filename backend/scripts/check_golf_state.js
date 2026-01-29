/**
 * CHECK GOLF SLOTS AND RULES (with correct lowercase 'golf')
 */

const mongoose = require('mongoose');
require('dotenv').config();

const TurfUnit = require('../models/TurfUnit');
const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');
const Owner = require('../models/Owner');
const Turf = require('../models/Turf');

const OWNER_EMAIL = '33333@gmail.com';
const TODAY = '2026-01-29';

async function main() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('🔌 Connected to MongoDB\n');

    const owner = await Owner.findOne({ email: OWNER_EMAIL }).populate('turf');
    if (!owner || !owner.turf) {
      throw new Error('Owner or turf not found');
    }

    console.log(`✅ Owner: ${owner.turfName || owner.email}`);
    console.log(`✅ Turf: ${owner.turf.turfName}\n`);

    // Get golf units (lowercase 'golf')
    const golfUnits = await TurfUnit.find({ 
      turf: owner.turf._id, 
      'metadata.sport': 'golf'  // lowercase!
    });

    console.log(`📋 GOLF UNITS (${golfUnits.length}):`);
    golfUnits.forEach(unit => {
      console.log(`   - ${unit.name} (${unit.code}) - ID: ${unit._id}`);
    });

    if (golfUnits.length === 0) {
      console.log('\n⚠️  No golf units found!');
      await mongoose.disconnect();
      return;
    }

    // Check slots for today
    const dateStart = new Date(TODAY + 'T00:00:00.000Z');
    const dateEnd = new Date(TODAY + 'T23:59:59.999Z');

    console.log(`\n📊 CHECKING SLOTS FOR ${TODAY}:`);
    console.log('=' .repeat(60));

    for (const unit of golfUnits) {
      const slots = await Slot.find({
        owner: owner._id,
        unit: unit._id,
        date: { $gte: dateStart, $lte: dateEnd }
      }).sort({ startTime: 1 });

      console.log(`\n${unit.name}:`);
      console.log(`   Total slots: ${slots.length}`);

      if (slots.length > 0) {
        // Price distribution
        const priceGroups = {};
        slots.forEach(slot => {
          const price = slot.price || 0;
          priceGroups[price] = (priceGroups[price] || 0) + 1;
        });

        console.log('   Prices:');
        Object.entries(priceGroups).sort((a, b) => a[0] - b[0]).forEach(([price, count]) => {
          console.log(`      ₹${price}: ${count} slots`);
        });

        // Category distribution
        const categoryGroups = {};
        slots.forEach(slot => {
          const cat = slot.category || 'none';
          if (!categoryGroups[cat]) {
            categoryGroups[cat] = { count: 0, prices: new Set(), statuses: new Set() };
          }
          categoryGroups[cat].count++;
          categoryGroups[cat].prices.add(slot.price);
          categoryGroups[cat].statuses.add(slot.status);
        });

        console.log('   Categories:');
        Object.entries(categoryGroups).forEach(([cat, data]) => {
          const prices = Array.from(data.prices).map(p => `₹${p}`).join(', ');
          const statuses = Array.from(data.statuses).join(', ');
          console.log(`      ${cat}: ${data.count} slots (${prices}) [${statuses}]`);
        });
      }
    }

    // Check rules
    console.log(`\n\n📜 CHECKING SLOT RULES:`);
    console.log('=' .repeat(60));

    const rules = await SlotRule.find({
      owner: owner._id,
      turf: owner.turf._id,
      date_start: { $lte: new Date(TODAY) },
      date_end: { $gte: new Date(TODAY) }
    }).sort({ 'metadata.category': 1 });

    console.log(`Found ${rules.length} active rules:\n`);
    
    if (rules.length === 0) {
      console.log('   ⚠️  NO RULES FOUND!');
      console.log('   This means the "Save & Apply" button didn\'t create rules.');
    } else {
      rules.forEach(rule => {
        const unit = golfUnits.find(u => u._id.toString() === rule.unit?.toString());
        const unitName = unit ? unit.name : `Unknown (${rule.unit})`;
        const category = rule.metadata?.category || 'unknown';
        const timeRanges = rule.time_ranges.map(r => `${r.start}-${r.end}`).join(', ');
        const price = rule.action === 'PRICE' ? `₹${rule.price}` : 'CLOSE';
        
        console.log(`   ${category.padEnd(15)}: ${price.padEnd(8)} ${timeRanges.padEnd(20)} → ${unitName}`);
      });
    }

    // DIAGNOSIS
    console.log(`\n\n🔍 DIAGNOSIS:`);
    console.log('=' .repeat(60));

    const totalSlots = await Slot.countDocuments({
      owner: owner._id,
      date: { $gte: dateStart, $lte: dateEnd }
    });

    const golfSlots = await Slot.countDocuments({
      owner: owner._id,
      unit: { $in: golfUnits.map(u => u._id) },
      date: { $gte: dateStart, $lte: dateEnd }
    });

    console.log(`Total slots for today: ${totalSlots}`);
    console.log(`Golf slots: ${golfSlots}`);
    console.log(`Golf units: ${golfUnits.length}`);
    console.log(`Active rules: ${rules.length}`);

    if (golfSlots === 0) {
      console.log('\n❌ NO GOLF SLOTS EXIST!');
      console.log('   → Need to generate slots first (click "Reset Today" or similar)');
    } else if (rules.length === 0) {
      console.log('\n❌ NO RULES EXIST!');
      console.log('   → "Save & Apply" button is not creating rules');
    } else {
      // Check if all slots have base price
      const basePriceCount = await Slot.countDocuments({
        owner: owner._id,
        unit: { $in: golfUnits.map(u => u._id) },
        date: { $gte: dateStart, $lte: dateEnd },
        price: 400
      });

      if (basePriceCount === golfSlots && golfSlots > 0) {
        console.log('\n❌ SYNC NOT WORKING!');
        console.log(`   All ${golfSlots} slots have base price ₹400`);
        console.log(`   But ${rules.length} rules exist`);
        console.log('   → Sync endpoint is not updating slots');
      } else {
        console.log('\n✅ Some slots have category prices');
      }
    }

  } catch (error) {
    console.error('\n❌ ERROR:', error.message);
    console.error(error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 Disconnected from MongoDB');
  }
}

main().catch(console.error);
