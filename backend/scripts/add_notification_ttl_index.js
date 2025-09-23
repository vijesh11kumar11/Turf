require('dotenv').config();
const mongoose = require('mongoose');
(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    const collection = mongoose.connection.collection('notifications');

    // Add TTL index on createdAt for ephemeral notifications (e.g., 30 days)
    const ttlSeconds = 30 * 24 * 60 * 60; // 30 days
    await collection.createIndex(
      { createdAt: 1 },
      { expireAfterSeconds: ttlSeconds, partialFilterExpression: { type: { $in: ['ephemeral'] } } }
    );

    console.log('TTL index added to notifications collection');
    await mongoose.disconnect();
  } catch (e) {
    console.error('Error adding TTL index:', e);
    process.exit(1);
  }
})();
