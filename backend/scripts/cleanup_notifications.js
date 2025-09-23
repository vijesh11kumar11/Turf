// Script to prune old notifications (older than 90 days) beyond a cap per user
// Usage: node scripts/cleanup_notifications.js
require('dotenv').config();
const mongoose = require('mongoose');
const Notification = require('../models/Notification');

(async () => {
  try {
    if(!process.env.MONGODB_URI){
      console.error('Missing MONGODB_URI');
      process.exit(1);
    }
    await mongoose.connect(process.env.MONGODB_URI);

    const cutoff = new Date(Date.now() - 90*24*60*60*1000);
    const result = await Notification.deleteMany({ createdAt: { $lt: cutoff } });
    console.log('Deleted old notifications:', result.deletedCount);

    // Optional: per-user cap (keep last 1000)
    const pipeline = [
      { $sort: { createdAt: -1 } },
      { $group: { _id: '$user', docs: { $push: '$_id' }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1000 } } }
    ];
    const groups = await Notification.aggregate(pipeline);
    for(const g of groups){
      const toRemove = g.docs.slice(1000); // keep first 1000 (newest)
      await Notification.deleteMany({ _id: { $in: toRemove } });
      console.log(`Trimmed ${toRemove.length} notifications for user ${g._id}`);
    }

    await mongoose.disconnect();
  } catch (e) {
    console.error('Cleanup failed', e);
    process.exit(1);
  }
})();
