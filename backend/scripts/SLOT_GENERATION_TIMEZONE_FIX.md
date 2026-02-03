# SLOT GENERATION TIMEZONE BUG FIX

## Problem Summary

When clicking "Morning" category (IST 6:00-12:00 AM) and selecting "Close", the system was incorrectly closing **Offpeak** slots (IST 12:30-6:00 AM) instead.

## Root Cause

The slot generation logic in `slotGenerationHelper.js` was treating hour indices (0-23) as **UTC hours** instead of **IST (local) hours**.

### What Was Happening

```javascript
// OLD CODE (BROKEN):
for(let hour=0; hour<24; hour++) {
  const start = new Date(dayClone); 
  start.setUTCHours(hour, minute, 0, 0); // ❌ Treating hour as UTC
  // ...
}
```

This caused:
- Loop `hour=0` → Created slot at **UTC 00:00** (IST 05:30 AM) labeled as "12:00 AM"
- Loop `hour=6` → Created slot at **UTC 06:00** (IST 11:30 AM) labeled as "6:00 AM"

So when you closed UTC 00:30-06:30 (which IS morning in IST), it matched slots labeled "12:30 AM - 6 AM" in the database!

## The Fix

Convert IST hours to UTC hours before storing:

```javascript
// NEW CODE (FIXED):
for(let hour=0; hour<24; hour++) {
  // Convert IST hour to UTC hour for storage
  // IST is UTC+5:30, so to get UTC from IST: subtract 330 minutes
  const istMinutes = hour * 60 + minute;
  const utcMinutes = istMinutes - 330;
  
  // Handle day wrap (negative UTC hours mean previous day)
  const normalizedUtcMinutes = ((utcMinutes % 1440) + 1440) % 1440;
  const utcHour = Math.floor(normalizedUtcMinutes / 60);
  const utcMinute = normalizedUtcMinutes % 60;
  
  const start = new Date(dayClone);
  if (utcMinutes < 0) {
    start.setUTCDate(start.getUTCDate() - 1);
  }
  start.setUTCHours(utcHour, utcMinute, 0, 0); // ✅ Now using UTC time
  // ...
}
```

### Additional Fixes

1. **Evening band calculation**: Changed from `start.getUTCHours() >= eveningHour` to `hour >= eveningHour` (use IST hour)
2. **Midnight boundary**: Changed from UTC midnight check to IST midnight check

## Files Modified

- `football-turf-/backend/controllers/slotGenerationHelper.js`
  - Lines 36-64: IST to UTC conversion logic
  - Line 64: Evening band determination based on IST hour

## Testing Steps

1. **Clear existing data**:
   ```bash
   cd football-turf-/backend
   node scripts/verify_slot_generation_fix.js
   ```

2. **In the UI**:
   - Refresh the page (Ctrl+Shift+R)
   - Select Football sport
   - Click "Set Base" → Enter price (e.g., 111) → Save
   - This will regenerate slots with the fix

3. **Test Morning category**:
   - Click "Morning" button
   - Click "Close" button
   - You should see slots from **6:00 AM to 11:30 AM** highlighted (NOT 12:30 AM - 6 AM)
   - Click "Save & Apply Changes"

4. **Verify in database**:
   ```bash
   node scripts/verify_slot_generation_fix.js
   ```
   
   Expected output:
   ```
   🔍 MORNING CATEGORY VERIFICATION (IST 6:00-12:00 = UTC 00:30-06:30):
   Total slots in Morning range (UTC 00:30-06:30): ~114 slots
   Expected: ~38 slots per unit (12 half-hours × 3 durations + overlap)
   ```

## Verification

After regenerating slots, check:
- ✅ Slots at IST 6:00 AM should have `startTime` = UTC 00:30
- ✅ Slots at IST 12:00 PM should have `startTime` = UTC 06:30
- ✅ Slots at IST 12:30 AM should have `startTime` = UTC 19:00 (previous day)
- ✅ Clicking "Morning" and "Close" should close slots from IST 6:00-11:30 AM

## Why Frontend Was Correct

The frontend `buildTodayRanges()` was **always correct** - it properly converted IST indices to UTC time ranges:
- Morning indices 12-23 → IST 6:00-12:00 → UTC 00:30-06:30 ✓

The bug was only in **slot generation** storing wrong timestamps.

## Impact

This fix ensures:
1. Slots are generated with correct IST→UTC conversion
2. Category selections (Morning, Afternoon, Evening, Offpeak) work as expected
3. Time ranges sent from frontend match actual slot times in database
4. No more "closing wrong slots" issues

## Prevention

To prevent similar issues:
- Always document timezone assumptions in comments
- Test with database queries after UI actions
- Verify actual stored UTC times match expected IST times
- Use verification scripts to check timezone conversions
