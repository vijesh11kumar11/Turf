/**
 * Cleanup script for TodaySlotHistory
 * Deletes records older than 15 days
 * Can be run manually or via cron job at midnight
 * 
 * Usage: node scripts/cleanup_today_history.js
 */

const mongoose = require('mongoose');
const TodaySlotHistory = require('../models/TodaySlotHistory');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/football-turf-db';

async function cleanupOldHistory() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const fifteenDaysAgo = new Date();
    fifteenDaysAgo.setDate(fifteenDaysAgo.getDate() - 15);

    const result = await TodaySlotHistory.deleteMany({
      archived_at: { $lt: fifteenDaysAgo }
    });

    console.log(`🗑️  Deleted ${result.deletedCount} history records older than 15 days`);
    console.log(`📅 Cutoff date: ${fifteenDaysAgo.toISOString()}`);

    await mongoose.disconnect();
    console.log('✅ Cleanup complete');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error during cleanup:', error);
    process.exit(1);
  }
}

cleanupOldHistory();
