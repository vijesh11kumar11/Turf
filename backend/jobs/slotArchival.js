const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');
const TodaySlotHistory = require('../models/TodaySlotHistory');
const Owner = require('../models/Owner');
const logger = require('../utils/logger');

/**
 * Archives old slots (before today) to TodaySlotHistory collection
 * Runs daily to clean up past slots and maintain database performance
 */
async function runSlotArchival() {
  try {
    logger.info('[SlotArchival] Starting daily slot archival job');

    const cutoffDate = new Date();
    cutoffDate.setHours(0, 0, 0, 0); // Start of today

    // Find all old slots (available/closed, not booked) from all owners
    const oldSlots = await Slot.find({
      date: { $lt: cutoffDate },
      status: { $in: ['available', 'closed'] }
    }).lean();

    if (oldSlots.length === 0) {
      logger.info('[SlotArchival] No slots to archive');
      return { archived: 0, deleted: 0 };
    }

    logger.info(`[SlotArchival] Found ${oldSlots.length} old slots to archive`);

    // Group by owner, date, and sport
    const historyMap = new Map();

    for (const slot of oldSlots) {
      const dateKey = slot.date.toISOString().split('T')[0];
      const sport = slot.metadata?.sport || slot.sportType || 'unknown';
      const key = `${slot.owner}-${dateKey}-${sport}`;

      if (!historyMap.has(key)) {
        // Get turf ID from owner
        const ownerDoc = await Owner.findById(slot.owner).select('turf').lean();
        
        historyMap.set(key, {
          owner: slot.owner,
          turf: ownerDoc?.turf || null,
          date: slot.date,
          sportType: sport,
          rules: [],
          slotCount: 0
        });
      }

      const entry = historyMap.get(key);
      entry.slotCount++;
    }

    logger.info(`[SlotArchival] Grouped into ${historyMap.size} history entries`);

    // Create TodaySlotHistory records
    const historyDocs = Array.from(historyMap.values());
    const insertedHistory = await TodaySlotHistory.insertMany(historyDocs);
    
    logger.info(`[SlotArchival] Created ${insertedHistory.length} history records`);

    // Delete archived slots
    const slotIds = oldSlots.map(s => s._id);
    const deleteResult = await Slot.deleteMany({
      _id: { $in: slotIds }
    });

    logger.info(`[SlotArchival] Deleted ${deleteResult.deletedCount} archived slots`);

    // Also clean up old SlotRules (before today)
    const oldRules = await SlotRule.deleteMany({
      'metadata.date': { $lt: cutoffDate }
    });

    if (oldRules.deletedCount > 0) {
      logger.info(`[SlotArchival] Deleted ${oldRules.deletedCount} old slot rules`);
    }

    logger.info('[SlotArchival] Archival job completed successfully');

    return {
      archived: insertedHistory.length,
      deleted: deleteResult.deletedCount,
      rulesDeleted: oldRules.deletedCount
    };
  } catch (error) {
    logger.error('[SlotArchival] Error during archival job:', error);
    throw error;
  }
}

module.exports = { runSlotArchival };
