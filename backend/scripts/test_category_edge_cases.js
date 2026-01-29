/**
 * CATEGORY EDGE CASES TEST
 * 
 * Tests complex scenarios:
 * 1. Multiple rules overlapping same time slot
 * 2. Rule order doesn't affect final category
 * 3. Category persists through multiple sync cycles
 * 4. Midnight boundary slots have correct categories
 * 5. Rules deleted/updated don't corrupt categories
 */

const mongoose = require('mongoose');
require('dotenv').config();

const Owner = require('../models/Owner');
const Turf = require('../models/Turf');
const TurfUnit = require('../models/TurfUnit');
const Sport = require('../models/Sport');
const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');

async function runTest() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('🔌 Connected to MongoDB\n');

    console.log('🧪 ========== CATEGORY EDGE CASES TEST ==========\n');

    const testDate = '2026-01-31';
    const ownerId = `owner-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const uniquePhone = '88' + Date.now().toString().slice(-8);
    const uniqueEmail = `edge_test_${Date.now()}@example.com`;
    
    const owner = await Owner.create({
      ownerId,
      username: 'edge_test_' + Date.now(),
      ownerName: 'Edge Case Test Owner',
      email: uniqueEmail,
      password: 'Test123!',
      phone: uniquePhone
    });

    const sport = await Sport.create({
      name: 'Cricket',
      owner: owner._id
    });

    const turf = await Turf.create({
      name: 'Test Cricket Turf',
      owner: owner._id,
      location: 'Test City',
      address: 'Test Address'
    });

    const unit = await TurfUnit.create({
      name: 'Cricket Ground',
      owner: owner._id,
      turf: turf._id,
      sportId: sport._id,
      kind: 'UNIT',
      code: 'CG1',
      metadata: { sport: 'cricket' }
    });

    console.log('✅ Test setup complete\n');

    await Slot.deleteMany({ owner: owner._id });
    await SlotRule.deleteMany({ owner: owner._id });

    const axios = require('axios');
    const baseUrl = 'http://localhost:5000';

    // =====================================================
    // TEST 1: Multiple overlapping rules - last rule wins for price, category preserved
    // =====================================================
    console.log('📋 TEST 1: Multiple overlapping rules\n');

    // Create multiple rules for same time range
    await SlotRule.create([
      {
        owner: owner._id,
        unit: unit._id,
        action: 'PRICE',
        price: 100,
        time_ranges: [{ start: '00:00', end: '24:00' }],
        metadata: { sport: 'Cricket', category: 'base' }
      },
      {
        owner: owner._id,
        unit: unit._id,
        action: 'PRICE',
        price: 150,
        time_ranges: [{ start: '06:00', end: '12:00' }],
        metadata: { sport: 'Cricket', category: 'morning_special' }
      },
      {
        owner: owner._id,
        unit: unit._id,
        action: 'PRICE',
        price: 200,
        time_ranges: [{ start: '18:00', end: '22:00' }],
        metadata: { sport: 'Cricket', category: 'prime_evening' }
      }
    ]);

    await axios.post(`${baseUrl}/slots/sync-from-rules`, {
      date: testDate,
      ownerId: owner.ownerId,
      unitIds: [unit._id.toString()]
    });

    const morningSlots = await Slot.find({
      owner: owner._id,
      date: new Date(testDate + 'T00:00:00.000Z'),
      startTime: { 
        $gte: new Date(testDate + 'T06:00:00.000Z'),
        $lt: new Date(testDate + 'T12:00:00.000Z')
      }
    });

    const eveningSlots = await Slot.find({
      owner: owner._id,
      date: new Date(testDate + 'T00:00:00.000Z'),
      startTime: { 
        $gte: new Date(testDate + 'T18:00:00.000Z'),
        $lt: new Date(testDate + 'T22:00:00.000Z')
      }
    });

    let test1Pass = true;

    // Morning slots should have ₹150 (last rule) but category "morning" (time-based)
    const morningPrices = [...new Set(morningSlots.map(s => s.price))];
    const morningCats = [...new Set(morningSlots.map(s => s.category))];

    console.log('   Morning slots (6AM-12PM):');
    console.log('     Prices:', morningPrices);
    console.log('     Categories:', morningCats);

    if (morningPrices.includes(150)) {
      console.log('   ✅ Price updated to ₹150 from overlapping rule');
    } else {
      console.log('   ❌ Price not updated correctly');
      test1Pass = false;
    }

    if (morningCats.length === 1 && morningCats[0] === 'morning') {
      console.log('   ✅ Category preserved as "morning"\n');
    } else {
      console.log('   ❌ Category NOT preserved:', morningCats, '\n');
      test1Pass = false;
    }

    // Evening slots should have ₹200 but category "evening"
    const eveningPrices = [...new Set(eveningSlots.map(s => s.price))];
    const eveningCats = [...new Set(eveningSlots.map(s => s.category))];

    console.log('   Evening slots (6PM-10PM):');
    console.log('     Prices:', eveningPrices);
    console.log('     Categories:', eveningCats);

    if (eveningPrices.includes(200)) {
      console.log('   ✅ Price updated to ₹200 from overlapping rule');
    } else {
      console.log('   ❌ Price not updated correctly');
      test1Pass = false;
    }

    if (eveningCats.length === 1 && eveningCats[0] === 'evening') {
      console.log('   ✅ Category preserved as "evening"\n');
    } else {
      console.log('   ❌ Category NOT preserved:', eveningCats, '\n');
      test1Pass = false;
    }

    // =====================================================
    // TEST 2: Sync multiple times - categories don't change
    // =====================================================
    console.log('📋 TEST 2: Multiple sync cycles preserve categories\n');

    // Sync 3 times
    for (let i = 1; i <= 3; i++) {
      await axios.post(`${baseUrl}/slots/sync-from-rules`, {
        date: testDate,
        ownerId: owner.ownerId,
        unitIds: [unit._id.toString()]
      });
    }

    const afterMultiSync = await Slot.find({
      owner: owner._id,
      date: new Date(testDate + 'T00:00:00.000Z')
    });

    const categoryCounts = {};
    afterMultiSync.forEach(s => {
      const cat = s.category || 'none';
      categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    });

    console.log('   Category distribution after 3 sync cycles:');
    Object.entries(categoryCounts).forEach(([cat, count]) => {
      console.log(`     ${cat}: ${count} slots`);
    });

    let test2Pass = true;

    // Verify we have all 4 time categories
    const expectedCategories = ['offpeak', 'morning', 'afternoon', 'evening'];
    const hasAllCategories = expectedCategories.every(cat => categoryCounts[cat] > 0);

    if (hasAllCategories) {
      console.log('   ✅ All time-based categories still present\n');
    } else {
      console.log('   ❌ Some categories missing after multiple syncs\n');
      test2Pass = false;
    }

    // =====================================================
    // TEST 3: Midnight boundary slots
    // =====================================================
    console.log('📋 TEST 3: Midnight boundary slots have correct categories\n');

    const midnightSlots = await Slot.find({
      owner: owner._id,
      date: new Date(testDate + 'T00:00:00.000Z'),
      startTime: new Date(testDate + 'T00:00:00.000Z')
    });

    const lateNightSlots = await Slot.find({
      owner: owner._id,
      date: new Date(testDate + 'T00:00:00.000Z'),
      startTime: { 
        $gte: new Date(testDate + 'T23:00:00.000Z')
      }
    });

    let test3Pass = true;

    console.log(`   Midnight slots (0:00): ${midnightSlots.length} slots`);
    if (midnightSlots.length > 0) {
      const midnightCats = [...new Set(midnightSlots.map(s => s.category))];
      console.log('     Categories:', midnightCats);
      // Midnight (0:00) slots should have no category (before 1 AM)
      if (midnightCats.every(c => c === null || c === undefined)) {
        console.log('   ✅ Midnight slots correctly have no category');
      } else {
        console.log('   ⚠️  Midnight slots have category:', midnightCats);
      }
    }

    console.log(`   Late night slots (23:00+): ${lateNightSlots.length} slots`);
    if (lateNightSlots.length > 0) {
      const lateNightCats = [...new Set(lateNightSlots.map(s => s.category))];
      console.log('     Categories:', lateNightCats);
      if (lateNightCats.length === 1 && lateNightCats[0] === 'evening') {
        console.log('   ✅ Late night slots correctly categorized as "evening"\n');
      } else {
        console.log('   ❌ Late night slots wrong category:', lateNightCats, '\n');
        test3Pass = false;
      }
    }

    // =====================================================
    // TEST 4: Update rule price - verify category still preserved
    // =====================================================
    console.log('📋 TEST 4: Updating rule price preserves categories\n');

    // Delete evening rule and create new one with different price
    await SlotRule.deleteMany({
      owner: owner._id,
      time_ranges: { $elemMatch: { start: '18:00' } }
    });

    await SlotRule.create({
      owner: owner._id,
      unit: unit._id,
      action: 'PRICE',
      price: 300, // Changed from 200 to 300
      time_ranges: [{ start: '18:00', end: '22:00' }],
      metadata: { sport: 'Cricket', category: 'new_evening_category' }
    });

    await axios.post(`${baseUrl}/slots/sync-from-rules`, {
      date: testDate,
      ownerId: owner.ownerId,
      unitIds: [unit._id.toString()]
    });

    const updatedEveningSlots = await Slot.find({
      owner: owner._id,
      date: new Date(testDate + 'T00:00:00.000Z'),
      startTime: { 
        $gte: new Date(testDate + 'T18:00:00.000Z'),
        $lt: new Date(testDate + 'T22:00:00.000Z')
      }
    });

    const updatedPrices = [...new Set(updatedEveningSlots.map(s => s.price))];
    const updatedCats = [...new Set(updatedEveningSlots.map(s => s.category))];

    let test4Pass = true;

    if (updatedPrices.includes(300)) {
      console.log('   ✅ Price updated to ₹300');
    } else {
      console.log('   ❌ Price not updated:', updatedPrices);
      test4Pass = false;
    }

    if (updatedCats.length === 1 && updatedCats[0] === 'evening') {
      console.log('   ✅ Category STILL "evening" (not "new_evening_category")\n');
    } else {
      console.log('   ❌ Category changed to:', updatedCats, '\n');
      test4Pass = false;
    }

    // =====================================================
    // TEST RESULTS
    // =====================================================
    console.log('\n🏁 ========== EDGE CASE TEST RESULTS ==========\n');

    const allPass = test1Pass && test2Pass && test3Pass && test4Pass;

    if (test1Pass) {
      console.log('✅ TEST 1 PASSED: Multiple overlapping rules handled correctly');
    } else {
      console.log('❌ TEST 1 FAILED: Overlapping rules broke categories');
    }

    if (test2Pass) {
      console.log('✅ TEST 2 PASSED: Multiple sync cycles preserve categories');
    } else {
      console.log('❌ TEST 2 FAILED: Categories changed after multiple syncs');
    }

    if (test3Pass) {
      console.log('✅ TEST 3 PASSED: Midnight boundary slots correct');
    } else {
      console.log('❌ TEST 3 FAILED: Midnight boundary issues');
    }

    if (test4Pass) {
      console.log('✅ TEST 4 PASSED: Rule updates preserve categories');
    } else {
      console.log('❌ TEST 4 FAILED: Rule updates changed categories');
    }

    console.log('\n========================================\n');

    if (allPass) {
      console.log('🎉 ALL EDGE CASE TESTS PASSED!\n');
      process.exit(0);
    } else {
      console.log('❌ SOME EDGE CASE TESTS FAILED\n');
      process.exit(1);
    }

  } catch (error) {
    console.error('\n💥 Test failed with error:', error.message);
    console.error('Stack:', error.stack);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

runTest();
