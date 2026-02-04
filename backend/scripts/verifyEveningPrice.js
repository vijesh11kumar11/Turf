const mongoose = require('mongoose');
require('dotenv').config();

const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');
const Owner = require('../models/Owner');

async function verifyEveningPrice() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Find the test owner
    const owner = await Owner.findOne({ phone: '3333333333' });
    if (!owner) {
      console.log('❌ Owner not found');
      return;
    }

    console.log(`📋 Owner: ${owner.username} (${owner.ownerId})\n`);

    // Get today's date
    const today = '2026-02-04';
    const dateStart = new Date(today + 'T00:00:00.000Z');
    const dateEnd = new Date(dateStart);
    dateEnd.setUTCDate(dateEnd.getUTCDate() + 1);

    console.log(`📅 Checking slots for: ${today}\n`);

    // Get all slot rules
    const rules = await SlotRule.find({ 
      owner: owner._id,
      date_start: { $lte: dateStart },
      date_end: { $gte: dateStart }
    }).lean();

    console.log(`📜 Total SlotRules: ${rules.length}`);
    rules.forEach(r => {
      console.log(`   - ${r.action} ${r.price ? '₹' + r.price : ''} | Category: ${r.metadata?.category || 'none'} | Unit: ${r.unit || 'all'} | Ranges: ${r.time_ranges?.length || 0}`);
    });

    // Get slots in evening time (12:30-18:30 UTC which is 6 PM-12 AM IST)
    const eveningStart = new Date(`${today}T12:30:00.000Z`);
    const eveningEnd = new Date(`${today}T18:30:00.000Z`);

    const eveningSlots = await Slot.find({
      owner: owner._id,
      date: { $gte: dateStart, $lt: dateEnd },
      startTime: { $gte: eveningStart, $lt: eveningEnd },
      status: 'available'
    }).sort({ startTime: 1 }).lean();

    console.log(`\n🌆 Evening Slots (18:00-00:00 IST / 12:30-18:30 UTC): ${eveningSlots.length} slots`);
    
    if (eveningSlots.length > 0) {
      const priceCounts = eveningSlots.reduce((acc, slot) => {
        acc[slot.price] = (acc[slot.price] || 0) + 1;
        return acc;
      }, {});

      console.log('\n💰 Price Distribution in Evening:');
      Object.entries(priceCounts).forEach(([price, count]) => {
        const status = price === '1000' ? '✅ CORRECT' : '❌ WRONG (should be ₹1000)';
        console.log(`   ₹${price}: ${count} slots ${status}`);
      });

      // Show first 3 evening slots
      console.log('\n📊 Sample Evening Slots:');
      eveningSlots.slice(0, 3).forEach(slot => {
        const time = new Date(slot.startTime);
        const istHour = time.getUTCHours() + 5;
        const istMin = time.getUTCMinutes() + 30;
        console.log(`   ${String(istHour % 24).padStart(2, '0')}:${String(istMin % 60).padStart(2, '0')} IST → ₹${slot.price} | Unit: ${slot.unit}`);
      });
    }

    // Get base price slots (should be ₹500)
    const baseSlots = await Slot.find({
      owner: owner._id,
      date: { $gte: dateStart, $lt: dateEnd },
      price: 500,
      status: 'available'
    }).lean();

    console.log(`\n💵 Base Price (₹500) Slots: ${baseSlots.length} total`);

    // Get evening price slots (should be ₹1000)
    const eveningPriceSlots = await Slot.find({
      owner: owner._id,
      date: { $gte: dateStart, $lt: dateEnd },
      price: 1000,
      status: 'available'
    }).lean();

    console.log(`💎 Evening Price (₹1000) Slots: ${eveningPriceSlots.length} total`);

    console.log(`\n🔍 Verdict:`);
    if (eveningSlots.length > 0 && eveningSlots.every(s => s.price === 1000)) {
      console.log('✅ All evening slots have correct price (₹1000)');
    } else if (eveningSlots.some(s => s.price === 500)) {
      console.log('❌ Some evening slots have base price (₹500) - OVERLAP ISSUE!');
    } else {
      console.log('⚠️ Unexpected state - check slot data');
    }

    mongoose.disconnect();
  } catch (error) {
    console.error('❌ Error:', error);
    mongoose.disconnect();
  }
}

verifyEveningPrice();
