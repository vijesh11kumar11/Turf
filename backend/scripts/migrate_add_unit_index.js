// Migration: adjust Slot unique index to include unit field.
// Usage: set MONGO_URI in environment and run: node scripts/migrate_add_unit_index.js
// This will:
// 1. Drop legacy unique index { owner:1, startTime:1, durationMinutes:1 }
// 2. Create new unique index { owner:1, unit:1, startTime:1, durationMinutes:1 }
// 3. Report any duplicate conflicts it detects beforehand (so you can resolve manually)

require('dotenv').config();
const mongoose = require('mongoose');

const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://localhost:27017/football_turf';

(async()=> {
  console.log('[Migration] Connecting to', MONGO_URI);
  await mongoose.connect(MONGO_URI);
  const db = mongoose.connection.db;
  const collection = db.collection('slots');

  console.log('[Migration] Listing existing indexes...');
  const indexes = await collection.indexes();
  const legacy = indexes.find(i=> JSON.stringify(i.key) === JSON.stringify({ owner:1, startTime:1, durationMinutes:1 }));
  if(legacy){
    console.log('[Migration] Found legacy index name:', legacy.name, 'dropping...');
    await collection.dropIndex(legacy.name).catch(e=> console.warn('Drop legacy index warning:', e.message));
  } else {
    console.log('[Migration] Legacy index not found (already removed)');
  }

  // Detect potential duplicates across different units that would have collided under legacy index
  console.log('[Migration] Scanning for potential cross-unit duplicates (same owner,startTime,durationMinutes)...');
  const dupAgg = await collection.aggregate([
    { $group: { _id: { owner:'$owner', startTime:'$startTime', durationMinutes:'$durationMinutes' }, count: { $sum:1 }, units: { $addToSet: '$unit' } } },
    { $match: { count: { $gt:1 } } },
    { $limit: 10 }
  ]).toArray();
  if(dupAgg.length){
    console.log('[Migration] Found sample duplicate groups (expected when multiple units share times):');
    dupAgg.forEach(g=> console.log('  ->', g._id, 'count', g.count, 'units', g.units));
  } else {
    console.log('[Migration] No duplicate groups detected.');
  }

  console.log('[Migration] Creating new unit-aware unique index...');
  await collection.createIndex({ owner:1, unit:1, startTime:1, durationMinutes:1 }, { unique:true, name:'owner_unit_start_dur_unique' });
  console.log('[Migration] Done. Current indexes:');
  console.log(await collection.indexes());
  await mongoose.disconnect();
  console.log('[Migration] Complete.');
})();
