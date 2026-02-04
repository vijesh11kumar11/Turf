require('dotenv').config();
const mongoose = require('mongoose');
const SlotRule = require('../models/SlotRule');
const Slot = require('../models/Slot');
const Owner = require('../models/Owner');
const TurfUnit = require('../models/TurfUnit');

async function verifySlotRuleSync() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Find owner
    const owner = await Owner.findOne({ phone: '3333333333' });
    if (!owner) {
      console.log('❌ Owner not found');
      return;
    }

    console.log(`👤 Owner: ${owner.username} (${owner.ownerId})\n`);

    const targetDate = '2026-02-04';
    const dateStart = new Date(`${targetDate}T00:00:00.000Z`);
    const dateEnd = new Date(`${targetDate}T23:59:59.999Z`);

    console.log('━'.repeat(80));
    console.log('📋 SLOT RULES IN DATABASE');
    console.log('━'.repeat(80));

    // Get all slot rules for this owner
    const slotRules = await SlotRule.find({
      owner: owner._id,
      specific_date: targetDate
    }).populate('unit');

    console.log(`Total SlotRules found: ${slotRules.length}\n`);

    if (slotRules.length === 0) {
      console.log('⚠️  NO SLOT RULES FOUND!\n');
    } else {
      // Group by category
      const rulesByCategory = {};
      slotRules.forEach(rule => {
        const category = rule.metadata?.category || 'none';
        if (!rulesByCategory[category]) {
          rulesByCategory[category] = [];
        }
        rulesByCategory[category].push(rule);
      });

      // Display by category
      Object.keys(rulesByCategory).sort().forEach(category => {
        console.log(`\n📌 Category: ${category.toUpperCase()}`);
        console.log('─'.repeat(80));
        
        rulesByCategory[category].forEach((rule, idx) => {
          console.log(`\nRule ${idx + 1}:`);
          console.log(`  ID: ${rule._id}`);
          console.log(`  Unit: ${rule.unit?.name || 'Unknown'} (${rule.unit?._id})`);
          console.log(`  Sport: ${rule.metadata?.sport || 'N/A'}`);
          console.log(`  Action: ${rule.action}`);
          console.log(`  Price: ₹${rule.price || 0}`);
          console.log(`  Date: ${rule.specific_date}`);
          console.log(`  Time Ranges (UTC):`);
          rule.time_ranges.forEach((tr, i) => {
            console.log(`    ${i + 1}. ${tr.start} - ${tr.end}`);
          });
        });
      });
    }

    console.log('\n' + '━'.repeat(80));
    console.log('🎯 SLOTS IN DATABASE');
    console.log('━'.repeat(80));

    // Get all slots for this owner on this date
    const slots = await Slot.find({
      owner: owner._id,
      date: { $gte: dateStart, $lt: dateEnd }
    }).populate('unit').sort({ startTime: 1 });

    console.log(`Total Slots found: ${slots.length}\n`);

    if (slots.length === 0) {
      console.log('⚠️  NO SLOTS FOUND!\n');
    } else {
      // Group by status
      const slotsByStatus = {
        available: [],
        closed: [],
        booked: [],
        reserved: []
      };

      slots.forEach(slot => {
        if (slotsByStatus[slot.status]) {
          slotsByStatus[slot.status].push(slot);
        }
      });

      // Display stats
      console.log('📊 Slot Status Summary:');
      console.log(`  ✅ Available: ${slotsByStatus.available.length}`);
      console.log(`  🚫 Closed: ${slotsByStatus.closed.length}`);
      console.log(`  📅 Booked: ${slotsByStatus.booked.length}`);
      console.log(`  🔒 Reserved: ${slotsByStatus.reserved.length}`);

      // Group by price
      const slotsByPrice = {};
      slots.forEach(slot => {
        if (slot.status === 'available' || slot.status === 'booked') {
          const price = slot.price || 0;
          if (!slotsByPrice[price]) {
            slotsByPrice[price] = [];
          }
          slotsByPrice[price].push(slot);
        }
      });

      console.log('\n💰 Slots by Price:');
      Object.keys(slotsByPrice).sort((a, b) => Number(a) - Number(b)).forEach(price => {
        console.log(`  ₹${price}/slot: ${slotsByPrice[price].length} slots`);
      });

      // Show closed slots details
      if (slotsByStatus.closed.length > 0) {
        console.log('\n🚫 CLOSED SLOTS DETAILS:');
        console.log('─'.repeat(80));
        slotsByStatus.closed.forEach((slot, idx) => {
          const startTime = new Date(slot.startTime);
          console.log(`${idx + 1}. Unit: ${slot.unit?.name || 'Unknown'} | Time: ${startTime.toISOString()} | Duration: ${slot.duration}min`);
        });
      }

      // Show sample available slots
      if (slotsByStatus.available.length > 0) {
        console.log('\n✅ SAMPLE AVAILABLE SLOTS (first 10):');
        console.log('─'.repeat(80));
        slotsByStatus.available.slice(0, 10).forEach((slot, idx) => {
          const startTime = new Date(slot.startTime);
          console.log(`${idx + 1}. Unit: ${slot.unit?.name || 'Unknown'} | Time: ${startTime.toISOString()} | Price: ₹${slot.price} | Duration: ${slot.duration}min`);
        });
      }
    }

    console.log('\n' + '━'.repeat(80));
    console.log('🔍 SYNC VERIFICATION');
    console.log('━'.repeat(80));

    // Verify sync
    if (slotRules.length === 0) {
      console.log('⚠️  No SlotRules to verify sync against');
    } else {
      console.log('\n📝 Checking if Slots match SlotRules...\n');

      // For each rule, check if slots match
      for (const rule of slotRules) {
        console.log(`\n🔎 Rule: ${rule.action} ${rule.metadata?.category || 'none'} - Unit: ${rule.unit?.name}`);
        
        // For each time range in rule
        for (const tr of rule.time_ranges) {
          const [startHour, startMin] = tr.start.split(':').map(Number);
          const [endHour, endMin] = tr.end.split(':').map(Number);
          
          const rangeStart = new Date(dateStart);
          rangeStart.setUTCHours(startHour, startMin, 0, 0);
          
          const rangeEnd = new Date(dateStart);
          rangeEnd.setUTCHours(endHour, endMin, 0, 0);
          
          // Handle day overflow
          if (rangeEnd <= rangeStart) {
            rangeEnd.setDate(rangeEnd.getDate() + 1);
          }

          // Find slots in this time range for this unit
          const matchingSlots = slots.filter(slot => {
            return slot.unit._id.toString() === rule.unit._id.toString() &&
                   slot.startTime >= rangeStart &&
                   slot.startTime < rangeEnd;
          });

          console.log(`  Time Range: ${tr.start} - ${tr.end}`);
          console.log(`  Found ${matchingSlots.length} matching slots`);

          if (matchingSlots.length > 0) {
            // Check if they match the rule
            const expectedStatus = rule.action === 'CLOSE' ? 'closed' : 'available';
            const expectedPrice = rule.action === 'CLOSE' ? 0 : rule.price;

            const matching = matchingSlots.filter(s => 
              s.status === expectedStatus && 
              (rule.action === 'CLOSE' ? true : s.price === expectedPrice)
            );

            const notMatching = matchingSlots.filter(s => 
              s.status !== expectedStatus || 
              (rule.action !== 'CLOSE' && s.price !== expectedPrice)
            );

            if (matching.length === matchingSlots.length) {
              console.log(`  ✅ ALL slots match rule (${matching.length}/${matchingSlots.length})`);
            } else {
              console.log(`  ❌ MISMATCH: ${matching.length}/${matchingSlots.length} slots match`);
              console.log(`  ⚠️  ${notMatching.length} slots don't match:`);
              notMatching.slice(0, 5).forEach(s => {
                console.log(`     - Time: ${s.startTime.toISOString()} | Status: ${s.status} | Price: ₹${s.price} (expected: ${expectedStatus}, ₹${expectedPrice})`);
              });
            }
          } else {
            console.log(`  ⚠️  No slots found in this time range`);
          }
        }
      }
    }

    console.log('\n' + '━'.repeat(80));
    console.log('✅ VERIFICATION COMPLETE');
    console.log('━'.repeat(80) + '\n');

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error.stack);
  } finally {
    await mongoose.disconnect();
    console.log('\n✅ Disconnected from MongoDB');
  }
}

verifySlotRuleSync();
