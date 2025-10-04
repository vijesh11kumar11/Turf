#!/usr/bin/env node
/**
 * Migration: Backfill usernameLower for existing users & detect case-insensitive duplicates.
 *
 * What it does:
 *  1. Scans all users, grouping by lowercase(username).
 *  2. Reports groups with >1 user (potential duplicates that will violate the unique index on usernameLower).
 *  3. For non-conflicting users, sets usernameLower = username.toLowerCase() if missing or incorrect.
 *  4. Bulk updates in batches to reduce round trips.
 *  5. Provides a summary + remediation guidance for duplicates.
 *
 * Safe / Idempotent:
 *  - Running again will skip already-correct rows.
 *  - Does NOT modify conflicting rows to avoid unique index collisions.
 *
 * Usage:
 *  MONGODB_URI="mongodb://localhost/yourdb" node scripts/migrate_backfill_usernameLower.js
 *
 * Optional ENV:
 *  DRY_RUN=1   -> Only report, do not write changes.
 */

const mongoose = require('mongoose');
const User = require('../models/User');

(async () => {
  const startTs = Date.now();
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/football';
  const dryRun = !!process.env.DRY_RUN;

  console.log('--- usernameLower Backfill Migration ---');
  console.log('Mongo URI:', uri);
  console.log('Dry Run:', dryRun);

  try {
    await mongoose.connect(uri, { autoIndex: true });
    console.log('Connected to MongoDB');

    // Fetch all users (only needed fields)
    const users = await User.find({}, { username: 1, usernameLower: 1 }).lean();
    console.log('Total users found:', users.length);

    const groups = new Map(); // lower -> array of docs
    for (const u of users) {
      const lower = (u.username || '').toLowerCase();
      if (!groups.has(lower)) groups.set(lower, []);
      groups.get(lower).push(u);
    }

    const duplicates = [];
    const updates = [];

    for (const [lower, arr] of groups.entries()) {
      if (arr.length > 1) {
        // Potential conflict group.
        const conflictInfo = arr.map(u => ({ _id: u._id, username: u.username, usernameLower: u.usernameLower }));
        duplicates.push({ lower, count: arr.length, users: conflictInfo });
        continue; // Skip updates for conflicting group.
      }
      const u = arr[0];
      if (!u.usernameLower || u.usernameLower !== lower) {
        updates.push({
          updateOne: {
            filter: { _id: u._id },
            update: { $set: { usernameLower: lower } }
          }
        });
      }
    }

    console.log('\nPotential duplicates (case-insensitive) =>', duplicates.length);
    if (duplicates.length) {
      duplicates.slice(0, 20).forEach(d => {
        console.log(`  - '${d.lower}' has ${d.count} variants:`, d.users.map(x => `${x._id}:${x.username}`).join(', '));
      });
      if (duplicates.length > 20) console.log(`  ...and ${duplicates.length - 20} more groups`);
      console.log('\nACTION REQUIRED: Resolve these duplicates manually before relying on the unique index.');
      console.log('Suggested approach: decide canonical username casing, rename or merge others, then rerun this script.');
    } else {
      console.log('No duplicates detected.');
    }

    console.log('\nPending updates (non-conflicting):', updates.length);

    if (!dryRun && updates.length) {
      // Batch in chunks to avoid very large command.
      const BATCH = 500;
      let applied = 0;
      for (let i = 0; i < updates.length; i += BATCH) {
        const slice = updates.slice(i, i + BATCH);
        const res = await User.bulkWrite(slice, { ordered: false });
        applied += res.modifiedCount || 0;
      }
      console.log(`Applied updates: ${applied}`);
    } else if (dryRun) {
      console.log('Dry run: no updates applied.');
    } else {
      console.log('No updates needed (all rows already normalized).');
    }

    const durationMs = Date.now() - startTs;
    console.log(`\nMigration complete in ${durationMs} ms`);
    console.log('Summary:');
    console.log('  Users scanned      :', users.length);
    console.log('  Duplicate groups   :', duplicates.length);
    console.log('  Updatable documents:', updates.length);
    console.log('  Dry run            :', dryRun);

  } catch (err) {
    console.error('Migration failed:', err);
  } finally {
    await mongoose.disconnect().catch(()=>{});
    process.exit(0);
  }
})();
