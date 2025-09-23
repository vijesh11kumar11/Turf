// Migration: Update Slot uniqueness index to include turf to avoid collisions when unit=null across turfs.
// Safe to run multiple times (idempotent).
// Usage: node scripts/migrate_update_slot_index.js
require('dotenv').config();
const mongoose = require('mongoose');
const Slot = require('../models/Slot');

(async () => {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error('MONGODB_URI not set');
    }
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected');

    const collection = mongoose.connection.collection('slots');
    const indexes = await collection.indexes();

    const legacyName = indexes.find(i => JSON.stringify(i.key) === JSON.stringify({ owner:1, unit:1, startTime:1, durationMinutes:1 }))?.name;
    if (legacyName) {
      console.log('Dropping legacy index', legacyName);
      await collection.dropIndex(legacyName);
    } else {
      console.log('Legacy index not present (already removed)');
    }

    // Ensure new index exists
    const newSpec = { owner:1, turf:1, unit:1, startTime:1, durationMinutes:1 };
    const hasNew = indexes.some(i => JSON.stringify(i.key) === JSON.stringify(newSpec));
    if (!hasNew) {
      console.log('Creating new index', JSON.stringify(newSpec));
      await collection.createIndex(newSpec, { unique: true, background: true });
    } else {
      console.log('New index already exists');
    }

    console.log('Done');
    await mongoose.disconnect();
  } catch (e) {
    console.error('Migration error:', e);
    process.exit(1);
  }
})();
