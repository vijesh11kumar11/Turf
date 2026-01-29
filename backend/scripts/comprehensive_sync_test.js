const mongoose = require('mongoose');
require('dotenv').config();

// Comprehensive sync test
async function runSyncTest() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    
    const Slot = require('../models/Slot');
    const SlotRule = require('../models/SlotRule');
    const Owner = require('../models/Owner');
    const Turf = require('../models/Turf');
    const Sport = require('../models/Sport'); // Load Sport model
    const TurfUnit = require('../models/TurfUnit');
    
    console.log('\n🧪 ========== COMPREHENSIVE SYNC TEST ==========\n');
    
    // Get owner and units
    const owner = await Owner.findOne({}).populate('turf');
    if (!owner) {
      console.error('❌ No owner found! Cannot run test.');
      process.exit(1);
    }
    
    const units = await TurfUnit.find({ turf: owner.turf }).populate('sportId').limit(2);
    if (units.length === 0) {
      console.error('❌ No units found! Cannot run test.');
      process.exit(1);
    }
    
    const testUnit = units[0];
    console.log('✅ Test setup:');
    console.log('   Owner:', owner.ownerId);
    console.log('   Unit:', testUnit.name, '(' + testUnit._id + ')');
    console.log('   Sport:', testUnit.sportId?.name || testUnit.metadata?.sport || 'unknown');
    
    const testDate = '2026-01-29';
    const dateStart = new Date(testDate + 'T00:00:00.000Z');
    const dateEnd = new Date(testDate + 'T23:59:59.999Z');
    
    // STEP 1: Clean slate
    console.log('\n📝 STEP 1: Cleaning test data...');
    await Slot.deleteMany({ 
      owner: owner._id, 
      date: { $gte: dateStart, $lte: dateEnd }
    });
    await SlotRule.deleteMany({ 
      owner: owner._id,
      date_start: { $lte: dateEnd },
      date_end: { $gte: dateStart }
    });
    console.log('✅ Database cleaned');
    
    // STEP 2: Create test rules
    console.log('\n📝 STEP 2: Creating test SlotRules...');
    const testRules = [
      {
        owner: owner._id,
        turf: owner.turf,
        action: 'PRICE',
        price: 100,
        date_start: dateStart,
        date_end: dateStart,
        days_of_week: 127, // All days
        time_ranges: [{ start: '00:00', end: '24:00' }],
        unit: testUnit._id,
        metadata: { category: 'base', sport: testUnit.sportId?.name || 'football' }
      },
      {
        owner: owner._id,
        turf: owner.turf,
        action: 'PRICE',
        price: 200,
        date_start: dateStart,
        date_end: dateStart,
        days_of_week: 127,
        time_ranges: [{ start: '18:00', end: '24:00' }],
        unit: testUnit._id,
        metadata: { category: 'evening', sport: testUnit.sportId?.name || 'football' }
      },
      {
        owner: owner._id,
        turf: owner.turf,
        action: 'CLOSE',
        price: 0,
        date_start: dateStart,
        date_end: dateStart,
        days_of_week: 127,
        time_ranges: [{ start: '01:00', end: '06:00' }],
        unit: testUnit._id,
        metadata: { category: 'morning', sport: testUnit.sportId?.name || 'football' }
      }
    ];
    
    const createdRules = await SlotRule.insertMany(testRules);
    console.log('✅ Created', createdRules.length, 'SlotRules:');
    createdRules.forEach(r => {
      console.log('   -', r.action, '| ₹' + (r.price || 0), '| category:', r.metadata?.category, '| time:', r.time_ranges[0].start + '-' + r.time_ranges[0].end);
    });
    
    // STEP 3: Call sync endpoint (simulated)
    console.log('\n📝 STEP 3: Testing sync endpoint...');
    console.log('⏳ Calling syncSlotsFromRules...');
    
    const { syncSlotsFromRules } = require('../controllers/slotController');
    
    // Mock request/response objects
    const mockReq = {
      user: { role: 'owner', ownerId: owner.ownerId },
      body: {
        date: testDate,
        unitIds: [testUnit._id],
        rules: createdRules.map(r => ({
          action: r.action,
          price: r.price,
          time_ranges: r.time_ranges,
          unit: r.unit,
          metadata: r.metadata
        }))
      }
    };
    
    let syncResponse = null;
    const mockRes = {
      json: (data) => { syncResponse = data; },
      status: (code) => ({ json: (data) => { syncResponse = { status: code, ...data }; } })
    };
    
    await syncSlotsFromRules(mockReq, mockRes);
    
    console.log('✅ Sync completed');
    console.log('   Response:', syncResponse);
    
    // STEP 4: Verify slots were created
    console.log('\n📝 STEP 4: Verifying Slot DB...');
    const slots = await Slot.find({
      owner: owner._id,
      date: { $gte: dateStart, $lte: dateEnd },
      unit: testUnit._id
    }).sort({ startTime: 1 }).lean();
    
    console.log('📊 Total slots created:', slots.length);
    
    if (slots.length === 0) {
      console.error('❌ FAILED: No slots created!');
      process.exit(1);
    }
    
    // Check categories
    const categoryCount = {};
    slots.forEach(s => {
      const cat = s.category || s.metadata?.category || 'none';
      categoryCount[cat] = (categoryCount[cat] || 0) + 1;
    });
    console.log('📂 Slots by category:', categoryCount);
    
    // Check prices
    const priceCount = {};
    slots.forEach(s => {
      const price = s.price;
      priceCount['₹' + price] = (priceCount['₹' + price] || 0) + 1;
    });
    console.log('💰 Slots by price:', priceCount);
    
    // Check statuses
    const statusCount = {};
    slots.forEach(s => {
      statusCount[s.status] = (statusCount[s.status] || 0) + 1;
    });
    console.log('🔒 Slots by status:', statusCount);
    
    // Detailed verification
    console.log('\n🔍 Detailed verification:');
    
    // 1. Check base price slots (should be ₹100, category: base, status: available)
    const baseSlots = slots.filter(s => s.category === 'base' || s.metadata?.category === 'base');
    const basePriceCorrect = baseSlots.every(s => s.price === 100 && s.status === 'available');
    console.log('   Base price slots:', baseSlots.length, basePriceCorrect ? '✅ All ₹100, available' : '❌ Price/status mismatch');
    
    // 2. Check evening slots (should be ₹200, category: evening, status: available, time >= 18:00)
    const eveningSlots = slots.filter(s => {
      const hour = new Date(s.startTime).getUTCHours();
      return hour >= 18;
    });
    const eveningPriceCorrect = eveningSlots.every(s => s.price === 200 && (s.category === 'evening' || s.metadata?.category === 'evening'));
    console.log('   Evening slots (18:00+):', eveningSlots.length, eveningPriceCorrect ? '✅ All ₹200, category: evening' : '❌ Price/category mismatch');
    
    if (!eveningPriceCorrect) {
      console.log('      Sample evening slots:', eveningSlots.slice(0, 3).map(s => ({
        time: new Date(s.startTime).toISOString().substr(11, 5),
        price: s.price,
        category: s.category,
        status: s.status
      })));
    }
    
    // 3. Check closed slots (should be status: closed, time 01:00-06:00)
    const closedSlots = slots.filter(s => s.status === 'closed');
    const closedTimeCorrect = closedSlots.every(s => {
      const hour = new Date(s.startTime).getUTCHours();
      return hour >= 1 && hour < 6;
    });
    console.log('   Closed slots:', closedSlots.length, closedTimeCorrect ? '✅ All in 01:00-06:00 range' : '❌ Time range mismatch');
    
    // STEP 5: Test update (change evening price to ₹250)
    console.log('\n📝 STEP 5: Testing price update...');
    console.log('⏳ Changing evening price from ₹200 to ₹250...');
    
    await SlotRule.updateOne(
      { _id: createdRules[1]._id },
      { $set: { price: 250 } }
    );
    
    const updatedRules = await SlotRule.find({
      owner: owner._id,
      date_start: { $lte: dateEnd },
      date_end: { $gte: dateStart }
    }).lean();
    
    // Call sync again
    mockReq.body.rules = updatedRules.map(r => ({
      action: r.action,
      price: r.price,
      time_ranges: r.time_ranges,
      unit: r.unit,
      metadata: r.metadata
    }));
    
    await syncSlotsFromRules(mockReq, mockRes);
    console.log('✅ Sync completed after update');
    
    // Verify update
    const updatedSlots = await Slot.find({
      owner: owner._id,
      date: { $gte: dateStart, $lte: dateEnd },
      unit: testUnit._id
    }).lean();
    
    const updatedEveningSlots = updatedSlots.filter(s => {
      const hour = new Date(s.startTime).getUTCHours();
      return hour >= 18;
    });
    
    const eveningUpdateCorrect = updatedEveningSlots.every(s => s.price === 250);
    console.log('   Evening slots after update:', updatedEveningSlots.length, eveningUpdateCorrect ? '✅ All updated to ₹250' : '❌ Update failed');
    
    if (!eveningUpdateCorrect) {
      console.log('      Sample:', updatedEveningSlots.slice(0, 3).map(s => ({
        time: new Date(s.startTime).toISOString().substr(11, 5),
        price: s.price,
        expected: 250
      })));
    }
    
    // FINAL VERDICT
    console.log('\n🏁 ========== TEST RESULTS ==========\n');
    
    const allTestsPassed = 
      slots.length > 0 &&
      basePriceCorrect &&
      eveningPriceCorrect &&
      closedTimeCorrect &&
      eveningUpdateCorrect;
    
    if (allTestsPassed) {
      console.log('✅✅✅ ALL TESTS PASSED! ✅✅✅');
      console.log('\n📊 Summary:');
      console.log('   ✅ Slots auto-generated from rules');
      console.log('   ✅ Base price (₹100) applied correctly');
      console.log('   ✅ Evening price (₹200) applied correctly');
      console.log('   ✅ Closed status applied correctly');
      console.log('   ✅ Categories synced correctly');
      console.log('   ✅ Price updates sync immediately');
      console.log('\n🎉 SlotRule ↔ Slot DB sync is WORKING PERFECTLY!');
    } else {
      console.log('❌❌❌ SOME TESTS FAILED ❌❌❌');
      console.log('\nFailed checks:');
      if (slots.length === 0) console.log('   ❌ No slots created');
      if (!basePriceCorrect) console.log('   ❌ Base price sync failed');
      if (!eveningPriceCorrect) console.log('   ❌ Evening price sync failed');
      if (!closedTimeCorrect) console.log('   ❌ Closed slots sync failed');
      if (!eveningUpdateCorrect) console.log('   ❌ Price update sync failed');
    }
    
    console.log('\n========================================\n');
    
    process.exit(allTestsPassed ? 0 : 1);
    
  } catch (error) {
    console.error('\n❌ TEST FAILED WITH ERROR:');
    console.error(error);
    process.exit(1);
  }
}

runSyncTest();
