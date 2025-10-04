#!/usr/bin/env node
/**
 * Auto-fix case-insensitive username duplicates by appending numeric suffixes.
 *
 * STRATEGY
 *  - Group users by lower(username).
 *  - For groups with >1 users, keep canonical (oldest createdAt) as-is.
 *  - Others renamed to `${base}${n}` where n increments until free.
 *  - Updates `username` and `usernameLower` accordingly.
 *  - Skips any user already matching canonical & correct lower.
 *
 * SAFEGUARDS
 *  - DRY_RUN=1 -> no writes, only report planned changes.
 *  - Will not shorten or alter canonical username casing.
 *  - Avoids collisions by probing suffixes.
 *
 * USAGE
 *   DRY_RUN=1 MONGODB_URI="mongodb://localhost:27017/football" node scripts/migrate_fix_username_duplicates.js
 *   MONGODB_URI="..." node scripts/migrate_fix_username_duplicates.js
 */

const mongoose = require('mongoose');
const User = require('../models/User');

(async () => {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/football';
  const dryRun = !!process.env.DRY_RUN;
  console.log('--- Auto-Fix Username Duplicates ---');
  console.log('Mongo URI:', uri);
  console.log('Dry Run:', dryRun);

  try {
    await mongoose.connect(uri, { autoIndex: true });
    console.log('Connected');

    const users = await User.find({}, { username:1, usernameLower:1, createdAt:1 }).lean();
    console.log('Fetched users:', users.length);

    // Group by lowercase base
    const groups = new Map();
    for (const u of users) {
      const lower = (u.username || '').toLowerCase();
      if(!groups.has(lower)) groups.set(lower, []);
      groups.get(lower).push(u);
    }

    const changes = [];

    for (const [lower, arr] of groups.entries()) {
      if (arr.length <= 1) continue; // no conflict
      // sort by createdAt ascending (oldest kept)
      arr.sort((a,b) => new Date(a.createdAt) - new Date(b.createdAt));
      const canonical = arr[0];
      const existingTaken = new Set(arr.map(u => u.username.toLowerCase()));

      // Ensure canonical has proper usernameLower (not modifying casing)
      if(canonical.usernameLower !== lower) {
        changes.push({ _id: canonical._id, from: canonical.username, to: canonical.username, fixLower: true });
      }

      // Rename the rest
      let counter = 1;
      for(let i=1;i<arr.length;i++){
        const u = arr[i];
        // generate next available suffix
        let candidate;
        while(true){
          candidate = lower + counter; // suffix
            counter++;
          if(!existingTaken.has(candidate)) break;
        }
        existingTaken.add(candidate);
        // Preserve original case for base? We'll use canonical lower + suffix (consistent style)
        const newUsername = candidate; // lower-case style (consistent)
        if(u.username === newUsername) continue; // unlikely but safe
        changes.push({ _id: u._id, from: u.username, to: newUsername, fixLower: true });
      }
    }

    if(!changes.length){
      console.log('No duplicates found. Nothing to do.');
      return process.exit(0);
    }

    console.log('Planned changes:', changes.length);
    changes.slice(0,25).forEach(c => console.log(`  ${c._id}: ${c.from} -> ${c.to}`));
    if(changes.length > 25) console.log(`  ...and ${changes.length-25} more`);

    if(dryRun){
      console.log('Dry run mode - no writes performed.');
      return process.exit(0);
    }

    // Apply in batches
    const BATCH = 500;
    let applied = 0;
    for(let i=0;i<changes.length;i+=BATCH){
      const slice = changes.slice(i,i+BATCH);
      const ops = slice.map(c => ({
        updateOne: {
          filter: { _id: c._id },
          update: { $set: { username: c.to, usernameLower: c.to.toLowerCase() } }
        }
      }));
      const res = await User.bulkWrite(ops, { ordered:false });
      applied += res.modifiedCount || 0;
    }
    console.log('Applied username renames:', applied);
    console.log('Done. Re-run backfill & then create unique index if not present.');
  } catch(err){
    console.error('Auto-fix failed:', err);
  } finally {
    await mongoose.disconnect().catch(()=>{});
    process.exit(0);
  }
})();
