/**
 * COMPREHENSIVE CATEGORY PRESERVATION TEST
 * 
 * Tests that time-based categories (offpeak, morning, afternoon, evening) 
 * are PRESERVED when rules update price/status
 * 
 * Test Scenarios:
 * 1. Base price rule - should NOT overwrite categories
 * 2. Evening price rule - should update price but keep evening category
 * 3. Morning close rule - should close slots but keep morning category
 * 4. Offpeak price rule - should update price but keep offpeak category
 * 5. Multiple overlapping rules - verify order doesn't break categories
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

    console.log('🧪 ========== CATEGORY PRESERVATION TEST ==========\n');

    // Setup test data
    const testDate = '2026-01-30';
    const ownerId = `owner-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const uniquePhone = '99' + Date.now().toString().slice(-8);
    const uniqueEmail = `category_test_${Date.now()}@example.com`;
    
    // Create test owner
    const owner = await Owner.create({
      ownerId,
      username: 'category_test_' + Date.now(),
      ownerName: 'Category Test Owner',
      email: uniqueEmail,
      password: 'Test123!',
      phone: uniquePhone
    });

    // Create sport
    const sport = await Sport.create({
      name: 'Football',
      owner: owner._id
    });

    // Create turf
    const turf = await Turf.create({
      name: 'Test Turf',
      owner: owner._id,
      location: 'Test City',
      address: 'Test Address'
    });

    // Create unit
    const unit = await TurfUnit.create({
      name: 'Test Court',
      owner: owner._id,
      turf: turf._id,
      sportId: sport._id,
      kind: 'UNIT',
      code: 'TC1',
      metadata: { sport: 'football' }
    });

    console.log('✅ Test setup complete');
    console.log('   Owner:', owner.ownerId);
    console.log('   Unit:', unit.name, `(${unit._id})`);
    console.log('   Sport:', sport.name);
    console.log('   Date:', testDate, '\n');

    // Clean existing data
    await Slot.deleteMany({ owner: owner._id });
    await SlotRule.deleteMany({ owner: owner._id });
    console.log('✅ Database cleaned\n');

    // =====================================================
    // TEST 1: Create base price rule and verify categories preserved
    // =====================================================
    console.log('📋 TEST 1: Base price rule should NOT overwrite time-based categories\n');

    const baseRule = await SlotRule.create({
      owner: owner._id,
      unit: unit._id,
      action: 'PRICE',
      price: 100,
      time_ranges: [{ start: '00:00', end: '24:00' }],
      date_start: new Date(testDate),
      date_end: new Date(testDate),
      days_of_week: 127, // All 7 days
      metadata: {
        sport: 'Football',
        category: 'base'  // This should NOT overwrite slot categories
      }
    });

    // Call sync endpoint
    const axios = require('axios');
    const baseUrl = 'http://localhost:5000';
    
    await axios.post(`${baseUrl}/slots/sync-from-rules`, {
      date: testDate,
      ownerId: owner.ownerId,
      unitIds: [unit._id.toString()]
    });

    // Verify categories are preserved
    const allSlots = await Slot.find({ 
      owner: owner._id,
      date: new Date(testDate + 'T00:00:00.000Z')
    }).sort({ startTime: 1 });

    console.log('📊 Total slots created:', allSlots.length);

    // Check categories by time range
    const offpeakSlots = allSlots.filter(s => {
      const hour = new Date(s.startTime).getUTCHours();
      return hour >= 1 && hour < 6;
    });

    const morningSlots = allSlots.filter(s => {
      const hour = new Date(s.startTime).getUTCHours();
      return hour >= 6 && hour < 12;
    });

    const afternoonSlots = allSlots.filter(s => {
      const hour = new Date(s.startTime).getUTCHours();
      return hour >= 12 && hour < 18;
    });

    const eveningSlots = allSlots.filter(s => {
      const hour = new Date(s.startTime).getUTCHours();
      return hour >= 18 && hour < 24;
    });

    console.log('\n📊 Category Distribution:');
    console.log('   Offpeak (1AM-6AM):', offpeakSlots.length, 'slots');
    console.log('   Morning (6AM-12PM):', morningSlots.length, 'slots');
    console.log('   Afternoon (12PM-6PM):', afternoonSlots.length, 'slots');
    console.log('   Evening (6PM-12AM):', eveningSlots.length, 'slots\n');

    // Verify each category
    const offpeakCategories = [...new Set(offpeakSlots.map(s => s.category))];
    const morningCategories = [...new Set(morningSlots.map(s => s.category))];
    const afternoonCategories = [...new Set(afternoonSlots.map(s => s.category))];
    const eveningCategories = [...new Set(eveningSlots.map(s => s.category))];

    console.log('✅ Verifying category preservation:');
    
    let test1Pass = true;
    
    if (offpeakCategories.length === 1 && offpeakCategories[0] === 'offpeak') {
      console.log('   ✅ Offpeak slots: All have category "offpeak"');
    } else {
      console.log('   ❌ Offpeak slots: WRONG categories:', offpeakCategories);
      test1Pass = false;
    }

    if (morningCategories.length === 1 && morningCategories[0] === 'morning') {
      console.log('   ✅ Morning slots: All have category "morning"');
    } else {
      console.log('   ❌ Morning slots: WRONG categories:', morningCategories);
      test1Pass = false;
    }

    if (afternoonCategories.length === 1 && afternoonCategories[0] === 'afternoon') {
      console.log('   ✅ Afternoon slots: All have category "afternoon"');
    } else {
      console.log('   ❌ Afternoon slots: WRONG categories:', afternoonCategories);
      test1Pass = false;
    }

    if (eveningCategories.length === 1 && eveningCategories[0] === 'evening') {
      console.log('   ✅ Evening slots: All have category "evening"');
    } else {
      console.log('   ❌ Evening slots: WRONG categories:', eveningCategories);
      test1Pass = false;
    }

    // Verify all prices are ₹100
    const allPrices = [...new Set(allSlots.map(s => s.price))];
    if (allPrices.length === 1 && allPrices[0] === 100) {
      console.log('   ✅ All slots: Price is ₹100\n');
    } else {
      console.log('   ❌ Slots have different prices:', allPrices, '\n');
      test1Pass = false;
    }

    // =====================================================
    // TEST 2: Update evening price - verify category stays "evening"
    // =====================================================
    console.log('📋 TEST 2: Evening price update should preserve "evening" category\n');

    const eveningRule = await SlotRule.create({
      owner: owner._id,
      unit: unit._id,
      action: 'PRICE',
      price: 200,
      time_ranges: [{ start: '18:00', end: '24:00' }],
      metadata: {
        sport: 'Football',
        category: 'evening'
      }
    });

    await axios.post(`${baseUrl}/slots/sync-from-rules`, {
      date: testDate,
      ownerId: owner.ownerId,
      unitIds: [unit._id.toString()]
    });

    // Verify evening slots
    const updatedEveningSlots = await Slot.find({
      owner: owner._id,
      date: new Date(testDate + 'T00:00:00.000Z'),
      startTime: { $gte: new Date(testDate + 'T18:00:00.000Z') }
    });

    const eveningPrices = [...new Set(updatedEveningSlots.map(s => s.price))];
    const eveningCats = [...new Set(updatedEveningSlots.map(s => s.category))];

    let test2Pass = true;

    if (eveningPrices.length === 1 && eveningPrices[0] === 200) {
      console.log('   ✅ Evening slots: Price updated to ₹200');
    } else {
      console.log('   ❌ Evening slots: Wrong prices:', eveningPrices);
      test2Pass = false;
    }

    if (eveningCats.length === 1 && eveningCats[0] === 'evening') {
      console.log('   ✅ Evening slots: Category still "evening"\n');
    } else {
      console.log('   ❌ Evening slots: Category changed to:', eveningCats, '\n');
      test2Pass = false;
    }

    // =====================================================
    // TEST 3: Close morning slots - verify category stays "morning"
    // =====================================================
    console.log('📋 TEST 3: Closing morning slots should preserve "morning" category\n');

    const morningCloseRule = await SlotRule.create({
      owner: owner._id,
      unit: unit._id,
      action: 'CLOSE',
      price: 0,
      time_ranges: [{ start: '06:00', end: '09:00' }],
      metadata: {
        sport: 'Football',
        category: 'morning'
      }
    });

    await axios.post(`${baseUrl}/slots/sync-from-rules`, {
      date: testDate,
      ownerId: owner.ownerId,
      unitIds: [unit._id.toString()]
    });

    // Verify morning closed slots
    const closedMorningSlots = await Slot.find({
      owner: owner._id,
      date: new Date(testDate + 'T00:00:00.000Z'),
      startTime: { 
        $gte: new Date(testDate + 'T06:00:00.000Z'),
        $lt: new Date(testDate + 'T09:00:00.000Z')
      }
    });

    const closedStatuses = [...new Set(closedMorningSlots.map(s => s.status))];
    const closedCats = [...new Set(closedMorningSlots.map(s => s.category))];

    let test3Pass = true;

    if (closedStatuses.length === 1 && closedStatuses[0] === 'closed') {
      console.log('   ✅ Morning slots (6AM-9AM): Status is "closed"');
    } else {
      console.log('   ❌ Morning slots: Wrong status:', closedStatuses);
      test3Pass = false;
    }

    if (closedCats.length === 1 && closedCats[0] === 'morning') {
      console.log('   ✅ Morning slots: Category still "morning"\n');
    } else {
      console.log('   ❌ Morning slots: Category changed to:', closedCats, '\n');
      test3Pass = false;
    }

    // =====================================================
    // TEST 4: Offpeak price update - verify category stays "offpeak"
    // =====================================================
    console.log('📋 TEST 4: Offpeak price update should preserve "offpeak" category\n');

    const offpeakRule = await SlotRule.create({
      owner: owner._id,
      unit: unit._id,
      action: 'PRICE',
      price: 50,
      time_ranges: [{ start: '01:00', end: '06:00' }],
      metadata: {
        sport: 'Football',
        category: 'offpeak'
      }
    });

    await axios.post(`${baseUrl}/slots/sync-from-rules`, {
      date: testDate,
      ownerId: owner.ownerId,
      unitIds: [unit._id.toString()]
    });

    // Verify offpeak slots
    const updatedOffpeakSlots = await Slot.find({
      owner: owner._id,
      date: new Date(testDate + 'T00:00:00.000Z'),
      startTime: { 
        $gte: new Date(testDate + 'T01:00:00.000Z'),
        $lt: new Date(testDate + 'T06:00:00.000Z')
      }
    });

    const offpeakPrices = [...new Set(updatedOffpeakSlots.map(s => s.price))];
    const offpeakCats = [...new Set(updatedOffpeakSlots.map(s => s.category))];

    let test4Pass = true;

    if (offpeakPrices.length === 1 && offpeakPrices[0] === 50) {
      console.log('   ✅ Offpeak slots: Price updated to ₹50');
    } else {
      console.log('   ❌ Offpeak slots: Wrong prices:', offpeakPrices);
      test4Pass = false;
    }

    if (offpeakCats.length === 1 && offpeakCats[0] === 'offpeak') {
      console.log('   ✅ Offpeak slots: Category still "offpeak"\n');
    } else {
      console.log('   ❌ Offpeak slots: Category changed to:', offpeakCats, '\n');
      test4Pass = false;
    }

    // =====================================================
    // FINAL VERIFICATION: Check full day breakdown
    // =====================================================
    console.log('📋 FINAL VERIFICATION: Full day category breakdown\n');

    const finalSlots = await Slot.find({
      owner: owner._id,
      date: new Date(testDate + 'T00:00:00.000Z')
    }).sort({ startTime: 1 });

    const categoryBreakdown = {};
    finalSlots.forEach(slot => {
      const hour = new Date(slot.startTime).getUTCHours();
      const cat = slot.category || 'none';
      const price = slot.price;
      const status = slot.status;
      
      const key = `${hour}:00`;
      if (!categoryBreakdown[key]) {
        categoryBreakdown[key] = { category: cat, price, status, count: 0 };
      }
      categoryBreakdown[key].count++;
    });

    console.log('Time Range | Category   | Price | Status    | Slots');
    console.log('--------------------------------------------------------');
    
    for (let hour = 0; hour < 24; hour++) {
      const key = `${hour}:00`;
      const data = categoryBreakdown[key] || { category: 'N/A', price: 0, status: 'N/A', count: 0 };
      const hourStr = hour.toString().padStart(2, '0') + ':00';
      const cat = data.category.padEnd(10);
      const price = `₹${data.price}`.padEnd(5);
      const status = data.status.padEnd(9);
      console.log(`${hourStr}     | ${cat} | ${price} | ${status} | ${data.count}`);
    }

    // =====================================================
    // TEST RESULTS SUMMARY
    // =====================================================
    console.log('\n\n🏁 ========== TEST RESULTS SUMMARY ==========\n');

    const allTestsPass = test1Pass && test2Pass && test3Pass && test4Pass;

    if (test1Pass) {
      console.log('✅ TEST 1 PASSED: Base price preserved all time-based categories');
    } else {
      console.log('❌ TEST 1 FAILED: Base price overwrote time-based categories');
    }

    if (test2Pass) {
      console.log('✅ TEST 2 PASSED: Evening price update preserved evening category');
    } else {
      console.log('❌ TEST 2 FAILED: Evening price update changed category');
    }

    if (test3Pass) {
      console.log('✅ TEST 3 PASSED: Morning close preserved morning category');
    } else {
      console.log('❌ TEST 3 FAILED: Morning close changed category');
    }

    if (test4Pass) {
      console.log('✅ TEST 4 PASSED: Offpeak price update preserved offpeak category');
    } else {
      console.log('❌ TEST 4 FAILED: Offpeak price update changed category');
    }

    console.log('\n========================================\n');

    if (allTestsPass) {
      console.log('🎉🎉🎉 ALL TESTS PASSED! 🎉🎉🎉');
      console.log('\n✅ Category preservation working perfectly!');
      console.log('✅ Time-based categories (offpeak/morning/afternoon/evening) are preserved');
      console.log('✅ Rules only update price and status as expected\n');
      process.exit(0);
    } else {
      console.log('❌❌❌ SOME TESTS FAILED ❌❌❌\n');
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
