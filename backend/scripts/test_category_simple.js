/**
 * SIMPLE CATEGORY PRESERVATION TEST
 * Verifies that time-based categories are preserved when rules update prices
 */

const mongoose = require('mongoose');
require('dotenv').config();

const Owner = require('../models/Owner');
const Turf = require('../models/Turf');
const TurfUnit = require('../models/TurfUnit');
const Sport = require('../models/Sport');
const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');
const slotController = require('../controllers/slotController');

async function runTest() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('🔌 Connected to MongoDB\n');

    const testDate = '2026-02-01';
    const baseUrl = 'http://localhost:5000';
    
    // Create unique test owner
    const timestamp = Date.now();
    const owner = await Owner.create({
      ownerId: `test_${timestamp}`,
      username: `test_${timestamp}`,
      ownerName: 'Category Test',
      email: `test_${timestamp}@test.com`,
      password: 'Test123!',
      phone: '77' + timestamp.toString().slice(-8)
    });

    const sport = await Sport.create({ name: 'Football', owner: owner._id });
    const turf = await Turf.create({ name: 'Test Turf', owner: owner._id, location: 'Test', address: 'Test' });
    const unit = await TurfUnit.create({
      name: 'Court 1',
      owner: owner._id,
      turf: turf._id,
      sportId: sport._id,
      kind: 'UNIT',
      code: 'C1'
    });

    console.log('✅ Created test data\n');

    // Clean up
    await Slot.deleteMany({ owner: owner._id });
    await SlotRule.deleteMany({ owner: owner._id });

    // Create base price rule
    await SlotRule.create({
      owner: owner._id,
      unit: unit._id,
      action: 'PRICE',
      price: 100,
      time_ranges: [{ start: '00:00', end: '24:00' }],
      date_start: new Date(testDate),
      date_end: new Date(testDate),
      days_of_week: 127,
      metadata: { sport: 'Football', category: 'base' }
    });

    console.log('📋 TEST: Time-based categories should be preserved\n');

    // Load rules from database
    const rulesFromDb = await SlotRule.find({
      owner: owner._id,
      unit: unit._id
    }).lean();

    // Call sync function directly (no HTTP needed)
    const req = {
      body: {
        date: testDate,
        ownerId: owner.ownerId,
        unitIds: [unit._id.toString()],
        rules: rulesFromDb  // Pass rules in body as expected
      },
      user: { ownerId: owner.ownerId, role: 'owner' }  // This is what controller checks
    };
    let result = null;
    const res = {
      json: (data) => { result = data; return res; },
      status: (code) => res
    };
    
    await slotController.syncSlotsFromRules(req, res);
    console.log('Sync result:', result, '\n');

    // Check categories
    const slots = await Slot.find({
      owner: owner._id,
      date: new Date(testDate + 'T00:00:00.000Z')
    }).sort({ startTime: 1 });

    console.log(`✅ Created ${slots.length} slots\n`);

    // Group by time-based category
    const byCategory = {};
    slots.forEach(slot => {
      const cat = slot.category || 'none';
      byCategory[cat] = (byCategory[cat] || 0) + 1;
    });

    console.log('📊 Category Distribution:');
    Object.entries(byCategory).forEach(([cat, count]) => {
      console.log(`   ${cat}: ${count} slots`);
    });

    // Verify expected categories exist
    const hasOffpeak = byCategory.offpeak > 0;
    const hasMorning = byCategory.morning > 0;
    const hasAfternoon = byCategory.afternoon > 0;
    const hasEvening = byCategory.evening > 0;

    console.log('\n✅ Verification:');
    console.log(`   Offpeak (1AM-6AM): ${hasOffpeak ? '✅ Present' : '❌ Missing'}`);
    console.log(`   Morning (6AM-12PM): ${hasMorning ? '✅ Present' : '❌ Missing'}`);
    console.log(`   Afternoon (12PM-6PM): ${hasAfternoon ? '✅ Present' : '❌ Missing'}`);
    console.log(`   Evening (6PM-12AM): ${hasEvening ? '✅ Present' : '❌ Missing'}`);

    const allPresent = hasOffpeak && hasMorning && hasAfternoon && hasEvening;

    // Check that all slots have base price
    const allPrices100 = slots.every(s => s.price === 100);
    console.log(`   All prices ₹100: ${allPrices100 ? '✅ Correct' : '❌ Wrong'}`);

    console.log('\n========================================\n');

    if (allPresent && allPrices100) {
      console.log('🎉🎉🎉 TEST PASSED! 🎉🎉🎉\n');
      console.log('✅ Time-based categories preserved correctly');
      console.log('✅ Base price rule did NOT overwrite categories\n');
      process.exit(0);
    } else {
      console.log('❌❌❌ TEST FAILED ❌❌❌\n');
      if (!allPresent) {
        console.log('❌ Some time-based categories missing');
      }
      if (!allPrices100) {
        console.log('❌ Price inconsistency');
      }
      process.exit(1);
    }

  } catch (error) {
    console.error('\n💥 Error:', error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

runTest();
