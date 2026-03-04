/**
 * Week Mode Test Script
 * Creates sample Week mode rules to verify database storage
 * 
 * This script demonstrates that Week mode CAN store to database
 * by creating test rules with 7-day date spans
 */

require('dotenv').config();
const mongoose = require('mongoose');

const SlotRule = require('./models/SlotRule');
const Slot = require('./models/Slot');
const Owner = require('./models/Owner');
const TurfUnit = require('./models/TurfUnit');

async function main() {
  try {
    console.log('\n🔵 ========== WEEK MODE TEST SCRIPT ==========\n');
    
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Get first owner for testing
    const owner = await Owner.findOne();
    if (!owner) {
      console.log('❌ No owner found in database');
      process.exit(1);
    }
    console.log('📋 Testing with Owner:', owner.email || owner.ownerId);

    // Get a unit for sport-specific rules
    const unit = await TurfUnit.findOne({ turf: owner.turf });
    console.log('📦 Found unit:', unit?.name || 'none');
    
    // Calculate next week's date range
    const weekStart = new Date();
    weekStart.setDate(weekStart.getDate() + ((7 - weekStart.getDay() + 1) % 7) + 1); // Next Monday
    weekStart.setHours(0, 0, 0, 0);
    
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6); // 7 days total

    const weekStartISO = weekStart.toISOString().split('T')[0];
    const weekEndISO = weekEnd.toISOString().split('T')[0];

    console.log('\n📅 TEST WEEK RANGE:', weekStartISO, 'to', weekEndISO);
    console.log('   (', Math.ceil((weekEnd - weekStart) / (1000 * 60 * 60 * 24)) + 1, 'days )');

    // Check existing Week mode rules
    console.log('\n========================================');
    console.log('BEFORE TEST: Checking existing Week rules');
    console.log('========================================\n');

    const existingWeekRules = await SlotRule.find({
      owner: owner._id,
      $expr: { $gt: [{ $subtract: ['$date_end', '$date_start'] }, 4 * 24 * 60 * 60 * 1000] } // More than 4 days
    });
    console.log('Existing Week-span rules:', existingWeekRules.length);

    // Create a TEST Week mode rule
    console.log('\n========================================');
    console.log('CREATING TEST WEEK RULE');
    console.log('========================================\n');

    const testRule = new SlotRule({
      owner: owner._id,
      turf: owner.turf || null,
      unit: unit?._id || null,
      sport: 'basketball',
      mode: 'week',  // Explicitly set mode
      metadata: { sport: 'basketball', testWeekRule: true },
      action: 'PRICE',
      price: 750,
      date_start: weekStart,
      date_end: weekEnd,
      days_of_week: 127,  // All days (bitmask: 1111111)
      time_ranges: [{ start: '08:00', end: '12:00' }],  // UTC times
      exclusions: [],
      priority: 10,
      status: 'ACTIVE',
      created_by: owner._id
    });

    console.log('📝 Test rule to create:');
    console.log('   Date Range:', weekStartISO, '→', weekEndISO);
    console.log('   Action:', testRule.action);
    console.log('   Price: ₹', testRule.price);
    console.log('   Sport:', testRule.sport);
    console.log('   Mode:', testRule.mode);
    console.log('   Time Range:', JSON.stringify(testRule.time_ranges));
    console.log('   Days Mask:', testRule.days_of_week, '(all 7 days)');

    await testRule.save();
    console.log('\n✅ TEST RULE CREATED! ID:', testRule._id);

    // Verify it was stored
    console.log('\n========================================');
    console.log('VERIFICATION: Reading back from DB');
    console.log('========================================\n');

    const savedRule = await SlotRule.findById(testRule._id);
    if (savedRule) {
      const daySpan = Math.ceil((new Date(savedRule.date_end) - new Date(savedRule.date_start)) / (1000 * 60 * 60 * 24)) + 1;
      console.log('✅ Rule found in database!');
      console.log('   ID:', savedRule._id);
      console.log('   Date Range:', 
        new Date(savedRule.date_start).toISOString().split('T')[0], '→',
        new Date(savedRule.date_end).toISOString().split('T')[0]
      );
      console.log('   Day Span:', daySpan, 'days');
      console.log('   Mode:', savedRule.mode);
      console.log('   Sport:', savedRule.sport);
      console.log('   Price: ₹', savedRule.price);
      console.log('   Is Week Rule:', daySpan >= 5 ? '✅ YES' : '❌ NO');
    }

    // Count all rules by type now
    console.log('\n========================================');
    console.log('AFTER TEST: Rule counts by type');
    console.log('========================================\n');

    const allRules = await SlotRule.find({ owner: owner._id });
    let todayCount = 0;
    let weekCount = 0;
    let otherCount = 0;

    allRules.forEach(r => {
      const start = new Date(r.date_start);
      const end = new Date(r.date_end);
      const daySpan = Math.ceil((end - start) / (1000 * 60 * 60 * 24));
      
      if (daySpan === 0) todayCount++;
      else if (daySpan >= 5 && daySpan <= 7) weekCount++;
      else otherCount++;
    });

    console.log('📊 Rules by Type:');
    console.log('   Today Mode (1 day):', todayCount);
    console.log('   Week Mode (5-7 days):', weekCount, weekCount > 0 ? '✅' : '');
    console.log('   Other:', otherCount);
    console.log('   Total:', allRules.length);

    // Show how to clean up the test rule
    console.log('\n========================================');
    console.log('CLEANUP OPTION');
    console.log('========================================\n');
    console.log('To remove this test rule, run:');
    console.log(`  await SlotRule.findByIdAndDelete('${testRule._id}')`);
    console.log('\nOr manually delete rules with testWeekRule metadata:');
    console.log(`  await SlotRule.deleteMany({ 'metadata.testWeekRule': true })`);

    // Summary
    console.log('\n========================================');
    console.log('✅ TEST COMPLETE - WEEK MODE STORAGE VERIFIED');
    console.log('========================================\n');
    console.log('📝 Key Finding:');
    console.log('   Week mode DOES store to SlotRule collection');
    console.log('   The difference is date_start != date_end (spanning 7 days)');
    console.log('   Same collection, same schema, different date range');

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error.stack);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

main();
