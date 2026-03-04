const mongoose = require('mongoose');
require('dotenv').config();

const SlotRule = require('./models/SlotRule');
const Slot = require('./models/Slot');
const Owner = require('./models/Owner');
const TurfUnit = require('./models/TurfUnit');

async function checkWeekBasketballData() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('\n🔍 ========== CHECKING WEEK MODE BASKETBALL DATA ==========\n');

    // Find the owner
    const owner = await Owner.findOne({ phone: '3333333333' });
    if (!owner) {
      console.log('❌ Owner not found');
      return;
    }
    console.log('✅ Owner found:', owner.username, '(', owner.ownerId, ')');

    // Check the specific week range
    const weekStart = new Date('2025-02-10T00:00:00.000Z');
    const weekEnd = new Date('2025-02-17T00:00:00.000Z');
    
    console.log('\n📅 Checking week range:', weekStart.toISOString().split('T')[0], 'to', weekEnd.toISOString().split('T')[0]);

    // 1. Check SlotRules for this week
    console.log('\n📋 ========== SLOT RULES ==========');
    const rules = await SlotRule.find({
      owner: owner._id,
      mode: 'week',
      date_start: { $gte: weekStart, $lt: weekEnd }
    }).populate('unit').sort({ action: 1, 'metadata.category': 1 });

    console.log(`Found ${rules.length} rules for this week\n`);

    // Group by action and category
    const priceRules = rules.filter(r => r.action === 'PRICE');
    const closeRules = rules.filter(r => r.action === 'CLOSE');

    console.log('💰 PRICE Rules:', priceRules.length);
    priceRules.forEach(r => {
      const category = r.metadata?.category || r.category || 'base';
      const sport = r.metadata?.sport || 'unknown';
      const unit = r.unit?.name || 'All units';
      const timeRanges = r.time_ranges?.map(tr => `${tr.start}-${tr.end}`).join(', ') || 'No ranges';
      console.log(`  📌 ${category.padEnd(10)} | ₹${r.price} | ${sport} | ${unit}`);
      console.log(`     Time ranges: ${timeRanges}`);
    });

    console.log('\n🔒 CLOSE Rules:', closeRules.length);
    closeRules.forEach(r => {
      const category = r.metadata?.category || r.category || 'base';
      const sport = r.metadata?.sport || 'unknown';
      const unit = r.unit?.name || 'All units';
      const timeRanges = r.time_ranges?.map(tr => `${tr.start}-${tr.end}`).join(', ') || 'No ranges';
      console.log(`  📌 ${category.padEnd(10)} | CLOSED | ${sport} | ${unit}`);
      console.log(`     Time ranges: ${timeRanges}`);
    });

    // 2. Check actual Slots generated for this week
    console.log('\n\n📦 ========== ACTUAL SLOTS IN DATABASE ==========');
    
    const slots = await Slot.find({
      owner: owner._id,
      date: { $gte: weekStart, $lt: weekEnd }
    }).populate('unit').sort({ date: 1, startTime: 1 });

    console.log(`Found ${slots.length} total slots for this week\n`);

    // Group by date
    const slotsByDate = {};
    slots.forEach(slot => {
      const dateKey = slot.date.toISOString().split('T')[0];
      if (!slotsByDate[dateKey]) slotsByDate[dateKey] = [];
      slotsByDate[dateKey].push(slot);
    });

    // Analyze each date
    Object.keys(slotsByDate).sort().forEach(dateKey => {
      const dateSlots = slotsByDate[dateKey];
      console.log(`\n📅 ${dateKey} (${dateSlots.length} slots)`);
      
      // Count by status
      const available = dateSlots.filter(s => s.status === 'available');
      const closed = dateSlots.filter(s => s.status === 'closed');
      const booked = dateSlots.filter(s => s.status === 'booked');
      
      console.log(`   Status: 🟢 ${available.length} available, 🔴 ${closed.length} closed, 🟣 ${booked.length} booked`);
      
      // Count by price (for available slots)
      const priceGroups = {};
      available.forEach(s => {
        const price = s.price || 0;
        priceGroups[price] = (priceGroups[price] || 0) + 1;
      });
      
      console.log('   Prices:');
      Object.entries(priceGroups).sort((a, b) => Number(b[0]) - Number(a[0])).forEach(([price, count]) => {
        console.log(`     ₹${price}: ${count} slots`);
      });

      // Sample some slots to show details
      console.log('   Sample slots (first 10):');
      dateSlots.slice(0, 10).forEach(s => {
        const time = s.startTime.toISOString().split('T')[1].substring(0, 5);
        const status = s.status === 'available' ? '🟢' : s.status === 'closed' ? '🔴' : '🟣';
        const category = s.category || 'none';
        const price = s.status === 'available' ? `₹${s.price}` : 'N/A';
        console.log(`     ${status} ${time} UTC | ${category.padEnd(8)} | ${price.padEnd(6)} | ${s.unit?.name || 'No unit'}`);
      });
    });

    // 3. Check specific time ranges
    console.log('\n\n🔍 ========== VERIFICATION BY TIME RANGE ==========');
    
    // Check one sample date (Feb 10)
    const sampleDate = new Date('2025-02-10T00:00:00.000Z');
    const sampleSlots = await Slot.find({
      owner: owner._id,
      date: sampleDate
    }).populate('unit').sort({ startTime: 1 });

    console.log(`\n📅 Sample date: ${sampleDate.toISOString().split('T')[0]} (${sampleSlots.length} slots)`);
    
    // Offpeak should be 19:30-00:30 UTC (1 AM - 6 AM IST)
    const offpeakSlots = sampleSlots.filter(s => {
      const hour = s.startTime.getUTCHours();
      const min = s.startTime.getUTCMinutes();
      const totalMin = hour * 60 + min;
      // 19:30 UTC = 1170 minutes, 00:30 next day would be in next date
      // So within this date: 19:30-23:59 (1170-1439)
      return (totalMin >= 1170 && totalMin <= 1439) && s.status === 'available';
    });
    
    console.log(`\n⏰ Offpeak time range (19:30-00:30 UTC / 1 AM - 6 AM IST):`);
    console.log(`   Found ${offpeakSlots.length} available slots`);
    offpeakSlots.slice(0, 5).forEach(s => {
      const time = s.startTime.toISOString().split('T')[1].substring(0, 5);
      console.log(`   ${time} UTC | ₹${s.price} | ${s.unit?.name || 'No unit'}`);
    });
    
    // Evening should be closed (12:30-18:30 UTC / 6 PM - 12 AM IST)
    const eveningSlots = sampleSlots.filter(s => {
      const hour = s.startTime.getUTCHours();
      const min = s.startTime.getUTCMinutes();
      const totalMin = hour * 60 + min;
      // 12:30 UTC = 750 minutes, 18:30 UTC = 1110 minutes
      return totalMin >= 750 && totalMin < 1110;
    });
    
    console.log(`\n🌆 Evening time range (12:30-18:30 UTC / 6 PM - 12 AM IST):`);
    console.log(`   Found ${eveningSlots.length} slots`);
    console.log(`   Closed: ${eveningSlots.filter(s => s.status === 'closed').length}`);
    console.log(`   Available: ${eveningSlots.filter(s => s.status === 'available').length}`);
    eveningSlots.slice(0, 5).forEach(s => {
      const time = s.startTime.toISOString().split('T')[1].substring(0, 5);
      const status = s.status === 'closed' ? '🔴' : '🟢';
      const price = s.status === 'available' ? `₹${s.price}` : 'CLOSED';
      console.log(`   ${status} ${time} UTC | ${price} | ${s.unit?.name || 'No unit'}`);
    });

    // Base (rest of the day) should be ₹500
    const baseSlots = sampleSlots.filter(s => {
      const hour = s.startTime.getUTCHours();
      const min = s.startTime.getUTCMinutes();
      const totalMin = hour * 60 + min;
      // Not in offpeak (1170-1439) and not in evening (750-1109)
      return s.status === 'available' && !(totalMin >= 1170 && totalMin <= 1439) && !(totalMin >= 750 && totalMin < 1110);
    });
    
    console.log(`\n💰 Base/other times (should be ₹500):`);
    console.log(`   Found ${baseSlots.length} available slots`);
    const base500 = baseSlots.filter(s => s.price === 500);
    const baseOther = baseSlots.filter(s => s.price !== 500);
    console.log(`   ₹500: ${base500.length} slots ✅`);
    if (baseOther.length > 0) {
      console.log(`   Other prices: ${baseOther.length} slots ❌`);
      baseOther.slice(0, 3).forEach(s => {
        const time = s.startTime.toISOString().split('T')[1].substring(0, 5);
        console.log(`     ${time} UTC | ₹${s.price} (expected ₹500)`);
      });
    }

    // 4. Summary
    console.log('\n\n✅ ========== SUMMARY ==========');
    console.log(`📋 Rules created: ${rules.length} (${priceRules.length} PRICE, ${closeRules.length} CLOSE)`);
    console.log(`📦 Slots generated: ${slots.length} for week Feb 10-16, 2025`);
    console.log(`🏀 Sport: Basketball (check rules above for sport metadata)`);
    console.log('\n✅ Category verification:');
    console.log(`   - Offpeak (1-6 AM IST): Should be ₹300`);
    console.log(`   - Evening (6 PM-12 AM IST): Should be CLOSED`);
    console.log(`   - Base/Rest: Should be ₹500`);

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
  } finally {
    await mongoose.disconnect();
    console.log('\n🔌 Disconnected from database\n');
  }
}

checkWeekBasketballData();
