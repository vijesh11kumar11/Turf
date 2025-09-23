const Notification = require('../models/Notification');

// Cleanup: remove notifications older than RETENTION_DAYS and trim per-user above MAX_PER_USER
async function runNotificationCleanup() {
  const retentionDays = parseInt(process.env.NOTIFICATION_RETENTION_DAYS || '90', 10); // default 90
  const maxPerUser = parseInt(process.env.NOTIFICATION_MAX_PER_USER || '1000', 10); // default keep 1000 newest
  const cutoff = new Date(Date.now() - retentionDays*24*60*60*1000);

  try {
    const oldResult = await Notification.deleteMany({ createdAt: { $lt: cutoff } });
    if (oldResult.deletedCount) {
      console.log(`[NotifCleanup] Deleted old notifications: ${oldResult.deletedCount}`);
    }

    // Trim per user beyond cap
    const pipeline = [
      { $sort: { createdAt: -1 } },
      { $group: { _id: '$user', ids: { $push: '$_id' }, count: { $sum: 1 } } },
      { $match: { count: { $gt: maxPerUser } } }
    ];
    const groups = await Notification.aggregate(pipeline);
    for (const g of groups) {
      const excess = g.ids.slice(maxPerUser);
      if (excess.length) {
        await Notification.deleteMany({ _id: { $in: excess } });
        console.log(`[NotifCleanup] Trimmed ${excess.length} notifications for user ${g._id}`);
      }
    }
  } catch (e) {
    console.error('[NotifCleanup] Error:', e.message);
  }
}

module.exports = { runNotificationCleanup };
