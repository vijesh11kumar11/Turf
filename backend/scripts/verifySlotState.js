const mongoose = require('mongoose');
require('dotenv').config();

const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');
const Owner = require('../models/Owner');

async function verifySlotState() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    // Find the owner by phone number
    const owner = await Owner.findOne({ phone: '3333333333' });
    
    if (!owner) {
      console.log('❌ Owner with phone 3333333333 not found');
      console.log('Available owners:');
      const allOwners = await Owner.find({}).select('phone email ownerId').lean();
      allOwners.forEach(o => console.log(`  - Phone: ${o.phone}, Email: ${o.email}`));
      return;
    }

    console.log('🔍 Checking for owner: Phone', owner.phone, '| Email:', owner.email || 'none');
    console.log('📅 Date: 2026-02-04 (today)\n');

    // Get all rules for today
    const todayISO = '2026-02-04';
    const todayDate = new Date(todayISO + 'T00:00:00.000Z');
    const nextDay = new Date(todayDate);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);

    console.log('========== SLOT RULES ==========');
    const rules = await SlotRule.find({
      owner: owner._id,
      date_start: { $lte: todayDate },
      date_end: { $gte: todayDate }
    }).sort({ 'metadata.category': 1 }).lean();

    console.log(`Found ${rules.length} rules:\n`);
    rules.forEach((r, idx) => {
      console.log(`Rule ${idx + 1}:`);
      console.log(`  Category: ${r.metadata?.category || 'none'}`);
      console.log(`  Action: ${r.action}`);
      console.log(`  Price: ${r.price || 0}`);
      console.log(`  Time Ranges:`, r.time_ranges || [{ start: '00:00', end: '24:00' }]);
      console.log('');
    });

    // Get all slots for today
    console.log('========== ACTUAL SLOT DOCUMENTS ==========');
    const slots = await Slot.find({
      owner: owner._id,
      date: { $gte: todayDate, $lt: nextDay }
    }).sort({ startTime: 1 }).lean();

    console.log(`Found ${slots.length} slot documents\n`);

    // Group by hour and show status
    const slotsByHour = {};
    slots.forEach(s => {
      const start = new Date(s.startTime);
      const hour = start.getUTCHours();
      const min = start.getUTCMinutes();
      const timeStr = `${hour.toString().padStart(2, '0')}:${min.toString().padStart(2, '0')}`;
      
      if (!slotsByHour[timeStr]) {
        slotsByHour[timeStr] = [];
      }
      slotsByHour[timeStr].push(s);
    });

    // Show time slots with their status
    console.log('Time Slot Analysis:');
    console.log('==================\n');

    Object.keys(slotsByHour).sort().forEach(timeStr => {
      const slotsAtTime = slotsByHour[timeStr];
      slotsAtTime.forEach(s => {
        const statusIcon = s.status === 'closed' ? '🔴' : s.status === 'available' ? '🟢' : '🟣';
        console.log(`${statusIcon} ${timeStr} - Status: ${s.status.padEnd(10)} Price: ₹${s.price || 0}`);
      });
    });

    // Check specific problem areas
    console.log('\n========== PROBLEM AREA ANALYSIS ==========\n');
    
    // Offpeak times (1 AM - 6:30 AM UTC)
    console.log('🌙 Offpeak Times (should be CLOSED):');
    const offpeakSlots = slots.filter(s => {
      const hour = new Date(s.startTime).getUTCHours();
      return hour >= 1 && hour <= 6;
    });
    
    const offpeakClosed = offpeakSlots.filter(s => s.status === 'closed').length;
    const offpeakAvailable = offpeakSlots.filter(s => s.status === 'available').length;
    
    console.log(`  Total offpeak slots: ${offpeakSlots.length}`);
    console.log(`  Closed: ${offpeakClosed} ✓`);
    console.log(`  Available: ${offpeakAvailable} ${offpeakAvailable > 0 ? '❌ PROBLEM!' : '✓'}`);
    
    if (offpeakAvailable > 0) {
      console.log('\n  Details of AVAILABLE offpeak slots (should be closed):');
      offpeakSlots.filter(s => s.status === 'available').forEach(s => {
        const start = new Date(s.startTime);
        console.log(`    ${start.getUTCHours()}:${start.getUTCMinutes().toString().padStart(2,'0')} - Status: ${s.status}, Price: ₹${s.price}`);
      });
    }

    // Evening times (18:00 - 23:59 UTC = 6 PM - 12:30 AM)
    console.log('\n🌆 Evening Times (should be CLOSED):');
    const eveningSlots = slots.filter(s => {
      const hour = new Date(s.startTime).getUTCHours();
      return hour >= 18 && hour <= 23;
    });
    
    const eveningClosed = eveningSlots.filter(s => s.status === 'closed').length;
    const eveningAvailable = eveningSlots.filter(s => s.status === 'available').length;
    
    console.log(`  Total evening slots: ${eveningSlots.length}`);
    console.log(`  Closed: ${eveningClosed} ${eveningClosed === eveningSlots.length ? '✓' : '❌'}`);
    console.log(`  Available: ${eveningAvailable} ${eveningAvailable > 0 ? '❌ PROBLEM!' : '✓'}`);

    // Base price times (should be available with price)
    console.log('\n☀️ Base Price Times (6 AM - 6 PM, should be AVAILABLE):');
    const baseSlots = slots.filter(s => {
      const hour = new Date(s.startTime).getUTCHours();
      return hour >= 6 && hour < 18;
    });
    
    const baseAvailable = baseSlots.filter(s => s.status === 'available').length;
    const baseClosed = baseSlots.filter(s => s.status === 'closed').length;
    
    console.log(`  Total base slots: ${baseSlots.length}`);
    console.log(`  Available: ${baseAvailable} ${baseAvailable === baseSlots.length ? '✓' : '❌'}`);
    console.log(`  Closed: ${baseClosed} ${baseClosed > 0 ? '❌ PROBLEM!' : '✓'}`);

    console.log('\n========== SUMMARY ==========');
    const totalClosed = slots.filter(s => s.status === 'closed').length;
    const totalAvailable = slots.filter(s => s.status === 'available').length;
    console.log(`Total slots: ${slots.length}`);
    console.log(`Closed: ${totalClosed}`);
    console.log(`Available: ${totalAvailable}`);
    
    const hasProblems = offpeakAvailable > 0 || baseClosed > 0;
    console.log(`\n${hasProblems ? '❌ PROBLEMS DETECTED!' : '✅ Everything looks correct!'}`);

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await mongoose.connection.close();
    console.log('\n✅ Disconnected from MongoDB');
  }
}

verifySlotState();
