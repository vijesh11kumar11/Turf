require('dotenv').config();
const mongoose = require('mongoose');
const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');
const TodaySlotHistory = require('../models/TodaySlotHistory');
const Owner = require('../models/Owner');
const TurfUnit = require('../models/TurfUnit');

async function checkArchival() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB\n');

    const owner = await Owner.findOne({ phone: '3333333333' });
    if (!owner) {
      console.log('❌ Owner not found');
      return;
    }

    console.log(`👤 Owner: ${owner.username} (${owner.ownerId})\n`);

    // Today is Feb 4, 2026
    const TODAY = new Date('2026-02-04T00:00:00.000Z');
    const TOMORROW = new Date('2026-02-05T00:00:00.000Z');

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📅 CURRENT DATE: February 4, 2026');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    // Check all slots by date
    console.log('📊 ALL SLOTS BY DATE:');
    console.log('─────────────────────────────────────────────────────────────────────────');
    const allSlots = await Slot.find({ owner: owner._id }).lean();
    const byDate = {};
    allSlots.forEach(s => {
      const dateStr = s.date ? new Date(s.date).toISOString().split('T')[0] : 'no-date';
      byDate[dateStr] = (byDate[dateStr] || 0) + 1;
    });
    
    Object.entries(byDate).sort().forEach(([date, count]) => {
      const isPast = new Date(date) < TODAY;
      const isToday = date === '2026-02-04';
      const isFuture = new Date(date) > TODAY;
      
      let marker = '';
      if (isPast) marker = '⚠️  PAST - SHOULD BE ARCHIVED';
      else if (isToday) marker = '✅ TODAY';
      else if (isFuture) marker = '📅 FUTURE';
      
      console.log(`  ${date}: ${count} slots ${marker}`);
    });

    // Check today's slots specifically
    console.log('\n📍 TODAY\'S SLOTS (Feb 4, 2026):');
    console.log('─────────────────────────────────────────────────────────────────────────');
    const todaySlots = await Slot.find({
      owner: owner._id,
      date: { $gte: TODAY, $lt: TOMORROW }
    }).lean();
    
    console.log(`Total: ${todaySlots.length} slots`);
    
    if (todaySlots.length > 0) {
      const bySport = {};
      const byStatus = {};
      todaySlots.forEach(s => {
        const sport = s.metadata?.sport || s.sportType || 'unknown';
        const status = s.status || 'unknown';
        bySport[sport] = (bySport[sport] || 0) + 1;
        byStatus[status] = (byStatus[status] || 0) + 1;
      });
      console.log('  By Sport:', bySport);
      console.log('  By Status:', byStatus);
    }

    // Check old slots (before today)
    console.log('\n⏰ OLD SLOTS (Before Feb 4, 2026):');
    console.log('─────────────────────────────────────────────────────────────────────────');
    const oldSlots = await Slot.find({
      owner: owner._id,
      date: { $lt: TODAY }
    }).lean();
    
    console.log(`Total: ${oldSlots.length} slots`);
    
    if (oldSlots.length > 0) {
      const oldByDate = {};
      oldSlots.forEach(s => {
        const dateStr = s.date ? new Date(s.date).toISOString().split('T')[0] : 'no-date';
        oldByDate[dateStr] = (oldByDate[dateStr] || 0) + 1;
      });
      console.log('  Distribution:');
      Object.entries(oldByDate).sort().forEach(([date, count]) => {
        console.log(`    ${date}: ${count} slots`);
      });
      console.log('\n  ⚠️  WARNING: These old slots should be archived to TodaySlotHistory!');
    } else {
      console.log('  ✅ No old slots found - archival is working correctly');
    }

    // Check TodaySlotHistory
    console.log('\n📚 TODAYSLOTHISTORY COLLECTION:');
    console.log('─────────────────────────────────────────────────────────────────────────');
    const historyDocs = await TodaySlotHistory.find({ owner: owner._id }).lean();
    console.log(`Total archived: ${historyDocs.length} history records`);

    if (historyDocs.length > 0) {
      const historyByDate = {};
      historyDocs.forEach(h => {
        const dateStr = h.date ? new Date(h.date).toISOString().split('T')[0] : 'no-date';
        historyByDate[dateStr] = (historyByDate[dateStr] || 0) + 1;
      });
      
      console.log('  By Date:');
      Object.entries(historyByDate).sort().forEach(([date, count]) => {
        console.log(`    ${date}: ${count} records`);
      });

      console.log('\n  Recent entries:');
      historyDocs.slice(-5).forEach((h, i) => {
        const dateStr = h.date ? new Date(h.date).toISOString().split('T')[0] : 'NO-DATE';
        const archivedAt = h.archived_at ? new Date(h.archived_at).toISOString().split('T')[0] : 'NO-TIME';
        console.log(`    ${historyDocs.length - 5 + i + 1}. ${dateStr} | ${h.sportType} | ${h.slotCount} slots | Archived: ${archivedAt}`);
      });
    } else {
      console.log('  ❌ No archived slots found - archival may not be working');
    }

    // Check for automatic archival job
    console.log('\n🤖 ARCHIVAL AUTOMATION:');
    console.log('─────────────────────────────────────────────────────────────────────────');
    console.log('  Manual endpoint: POST /owner/slots/archive-old');
    console.log('  Automatic cron: NOT CONFIGURED (only notification cleanup scheduled)');
    console.log('  ⚠️  Note: Archival must be triggered manually or via cron job');

    // Final summary
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📋 SUMMARY');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`  Today's slots (Feb 4): ${todaySlots.length} ${todaySlots.length > 0 ? '✅' : '❌'}`);
    console.log(`  Old slots (before Feb 4): ${oldSlots.length} ${oldSlots.length > 0 ? '⚠️  NEED ARCHIVAL' : '✅'}`);
    console.log(`  Archived records: ${historyDocs.length} ${historyDocs.length > 0 ? '✅' : '⚠️'}`);

    if (oldSlots.length > 0) {
      console.log('\n💡 RECOMMENDATION:');
      console.log('  Run archival manually:');
      console.log('  POST /owner/slots/archive-old');
      console.log('  Body: { "beforeDate": "2026-02-04T00:00:00.000Z" }');
    }

    console.log('\n✅ Check complete\n');

    await mongoose.disconnect();
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

checkArchival();
