/**
 * FIX GOLF SETUP AND VERIFY SYNC
 * 
 * 1. Delete test "Golf Court 1" unit
 * 2. Check current slot state for Hole 1 and Hole 2
 * 3. Verify sync is working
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

    // Find owner
    const owner = await Owner.findOne({ email: OWNER_EMAIL }).populate('turf');
    if (!owner) {
      throw new Error(`Owner ${OWNER_EMAIL} not found`);
    }
    console.log(`✅ Found owner: ${owner.turfName || owner.email}`);

    const turf = owner.turf;
    if (!turf) {
      throw new Error('No turf found for owner');
    }

    // ============================================================
    // STEP 1: CHECK ALL GOLF UNITS
    // ============================================================
    console.log('\n📋 STEP 1: CHECK ALL GOLF UNITS');
    console.log('=' .repeat(60));

    const allGolfUnits = await TurfUnit.find({ 
      turf: turf._id, 
      'metadata.sport': 'Golf' 
    });

    console.log(`Found ${allGolfUnits.length} Golf units:`);
    allGolfUnits.forEach(unit => {
      console.log(`   - ${unit.name} (${unit.code}) - ID: ${unit._id}`);
    });

    // ============================================================
    // STEP 2: DELETE "Golf Court 1" TEST UNIT
    // ============================================================
    console.log('\n🗑️  STEP 2: DELETE TEST UNIT "Golf Court 1"');
    console.log('=' .repeat(60));

    const testUnit = await TurfUnit.findOne({
      turf: turf._id,
      name: 'Golf Court 1'
    });

    if (testUnit) {
      console.log(`Found test unit: ${testUnit.name} (${testUnit._id})`);
      
      // Delete slots for this unit
      const deletedSlots = await Slot.deleteMany({ unit: testUnit._id });
      console.log(`   Deleted ${deletedSlots.deletedCount} slots for this unit`);
      
      // Delete rules for this unit
      const deletedRules = await SlotRule.deleteMany({ unit: testUnit._id });
      console.log(`   Deleted ${deletedRules.deletedCount} rules for this unit`);
      
      // Delete the unit itself
      await TurfUnit.deleteOne({ _id: testUnit._id });
      console.log(`   ✅ Deleted test unit: ${testUnit.name}`);
    } else {
      console.log('   ℹ️  No "Golf Court 1" test unit found (already deleted?)');
    }

    // ============================================================
    // STEP 3: CHECK REMAINING UNITS (Hole 1, Hole 2)
    // ============================================================
    console.log('\n📋 STEP 3: CHECK YOUR GOLF UNITS');
    console.log('=' .repeat(60));

    const userGolfUnits = await TurfUnit.find({ 
      turf: turf._id, 
      'metadata.sport': 'Golf' 
    });

    console.log(`Remaining Golf units: ${userGolfUnits.length}`);
    userGolfUnits.forEach(unit => {
      console.log(`   ✅ ${unit.name} (${unit.code}) - ID: ${unit._id}`);
    });

    if (userGolfUnits.length === 0) {
      console.log('\n⚠️  WARNING: No Golf units remaining!');
      console.log('   You need to create Hole 1 and Hole 2 from the UI.');
      await mongoose.disconnect();
      return;
    }

    // ============================================================
    // STEP 4: CHECK CURRENT SLOT STATE
    // ============================================================
    console.log('\n🔍 STEP 4: CHECK CURRENT SLOT STATE');
    console.log('=' .repeat(60));

    const dateStart = new Date(TODAY + 'T00:00:00.000Z');
    const dateEnd = new Date(TODAY + 'T23:59:59.999Z');

    for (const unit of userGolfUnits) {
      console.log(`\n📊 Unit: ${unit.name}`);
      
      const slots = await Slot.find({
        owner: owner._id,
        unit: unit._id,
        date: { $gte: dateStart, $lte: dateEnd }
      }).sort({ startTime: 1 });

      console.log(`   Total slots: ${slots.length}`);

      if (slots.length > 0) {
        // Group by price
        const priceGroups = {};
        slots.forEach(slot => {
          const price = slot.price || 0;
          if (!priceGroups[price]) priceGroups[price] = 0;
          priceGroups[price]++;
        });

        console.log('   Price distribution:');
        Object.entries(priceGroups).forEach(([price, count]) => {
          console.log(`      ₹${price}: ${count} slots`);
        });

        // Check categories
        const categoryGroups = {};
        slots.forEach(slot => {
          const cat = slot.category || 'none';
          if (!categoryGroups[cat]) categoryGroups[cat] = { count: 0, prices: new Set() };
          categoryGroups[cat].count++;
          categoryGroups[cat].prices.add(slot.price);
        });

        console.log('   Category breakdown:');
        Object.entries(categoryGroups).forEach(([cat, data]) => {
          const prices = Array.from(data.prices).map(p => `₹${p}`).join(', ');
          console.log(`      ${cat}: ${data.count} slots (${prices})`);
        });
      } else {
        console.log('   ⚠️  NO SLOTS FOUND!');
      }
    }

    // ============================================================
    // STEP 5: CHECK SLOT RULES
    // ============================================================
    console.log('\n📜 STEP 5: CHECK SLOT RULES');
    console.log('=' .repeat(60));

    const rules = await SlotRule.find({
      owner: owner._id,
      turf: turf._id,
      date_start: { $lte: new Date(TODAY) },
      date_end: { $gte: new Date(TODAY) }
    }).sort({ 'metadata.category': 1 });

    console.log(`Found ${rules.length} active rules for today:`);
    rules.forEach(rule => {
      const unit = userGolfUnits.find(u => u._id.toString() === rule.unit?.toString());
      const unitName = unit ? unit.name : 'Unknown Unit';
      const category = rule.metadata?.category || 'unknown';
      const timeRanges = rule.time_ranges.map(r => `${r.start}-${r.end}`).join(', ');
      
      console.log(`   ${category}: ${rule.action} ${rule.price ? '₹' + rule.price : ''} (${timeRanges}) - Unit: ${unitName}`);
    });

    // ============================================================
    // STEP 6: VERIFY SYNC ISSUE
    // ============================================================
    console.log('\n🔍 STEP 6: DIAGNOSE SYNC ISSUE');
    console.log('=' .repeat(60));

    // Check if slots exist with base price only
    const allSlots = await Slot.find({
      owner: owner._id,
      date: { $gte: dateStart, $lte: dateEnd }
    });

    const basePriceSlots = allSlots.filter(s => s.price === 400);
    const categoryPriceSlots = allSlots.filter(s => s.price !== 400);

    console.log(`Total slots: ${allSlots.length}`);
    console.log(`Base price (₹400) slots: ${basePriceSlots.length}`);
    console.log(`Category price slots: ${categoryPriceSlots.length}`);

    if (basePriceSlots.length > 0 && categoryPriceSlots.length === 0) {
      console.log('\n⚠️  ISSUE DETECTED: All slots have base price!');
      console.log('   Rules exist but slots are not synced.');
      console.log('   Possible reasons:');
      console.log('   1. Sync endpoint was not called');
      console.log('   2. Category filtering is blocking updates');
      console.log('   3. Unit IDs mismatch between rules and slots');
    }

    // Check if rules and slots have matching units
    console.log('\n🔍 Checking unit ID matches:');
    const ruleUnitIds = [...new Set(rules.map(r => r.unit?.toString()).filter(Boolean))];
    const slotUnitIds = [...new Set(allSlots.map(s => s.unit?.toString()).filter(Boolean))];
    
    console.log('   Rule units:', ruleUnitIds);
    console.log('   Slot units:', slotUnitIds);
    
    const mismatch = ruleUnitIds.some(id => !slotUnitIds.includes(id)) || 
                     slotUnitIds.some(id => !ruleUnitIds.includes(id));
    
    if (mismatch) {
      console.log('   ❌ MISMATCH DETECTED! Rules and slots have different units!');
    } else {
      console.log('   ✅ Units match between rules and slots');
    }

    // ============================================================
    // SUMMARY
    // ============================================================
    console.log('\n' + '='.repeat(60));
    console.log('📊 SUMMARY');
    console.log('='.repeat(60));
    console.log(`Golf units: ${userGolfUnits.length}`);
    console.log(`Active rules: ${rules.length}`);
    console.log(`Total slots: ${allSlots.length}`);
    console.log(`Slots with category prices: ${categoryPriceSlots.length}`);
    
    if (categoryPriceSlots.length === 0 && rules.length > 1) {
      console.log('\n❌ SYNC NOT WORKING - Rules exist but slots not updated!');
    } else if (categoryPriceSlots.length > 0) {
      console.log('\n✅ Sync appears to be working!');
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
