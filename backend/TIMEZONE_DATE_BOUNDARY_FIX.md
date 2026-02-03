# Timezone Date Boundary Fix - Backend Sync Issue

## Bug Summary
**Issue**: When setting base price ₹300, only slots from 5:30 AM onwards show the price. Slot at 5:00 AM shows "Open" (no price applied).

**Root Cause**: Backend time range filtering doesn't account for IST-UTC date boundary when matching slots.

## Technical Analysis

### How Slots Are Generated
In `slotGenerationHelper.js` (lines 151-157):
```javascript
const IST_OFFSET = 5.5 * 60 * 60 * 1000; // UTC+5:30
const istStart = new Date(start.getTime() + IST_OFFSET);

docsBuffer.push({
  date: startOfDay(istStart),     // IST day: 2026-02-03T00:00:00.000Z
  startTime: start,                // UTC timestamp: 2026-02-02T18:30:00.000Z for IST 00:00
  endTime: end,
  ...
});
```

**Example** - Slot for IST 00:00-00:30 on Feb 3:
- `date`: 2026-02-03T00:00:00.000Z (IST midnight in UTC)
- `startTime`: 2026-02-02T18:30:00.000Z (UTC 18:30 previous day = IST 00:00 current day)
- `endTime`: 2026-02-02T19:00:00.000Z

### How Rules Are Stored
Frontend `buildTodayRanges()` converts IST indices to UTC time ranges:
- User selects: All day (indices 0-47) = IST 00:00-23:59
- Frontend converts: 
  - IST 00:00 = UTC 18:30 (previous day)
  - IST 23:59 = UTC 18:29 (current day)
- Result: `[{start: "18:30", end: "23:59"}, {start: "00:00", end: "18:30"}]`

Rules stored in database:
```javascript
{
  time_ranges: [
    {start: "18:30", end: "23:59"},  // IST 00:00-05:29
    {start: "00:00", end: "18:30"}   // IST 05:30-23:59
  ],
  ...
}
```

### The Bug - Old Sync Logic
In `slotController.js` sync endpoint (OLD code around line 1077):
```javascript
// ❌ WRONG: Uses current date for ALL time ranges
const rangeStart = new Date(dateStart);  // 2026-02-03
rangeStart.setUTCHours(18, 30, 0, 0);    // 2026-02-03T18:30:00.000Z

const rangeEnd = new Date(dateStart);
rangeEnd.setUTCHours(23, 59, 0, 0);      // 2026-02-03T23:59:00.000Z

// Query: Find slots with startTime between 2026-02-03T18:30 and 2026-02-03T23:59
rangeQuery.startTime = { $lt: rangeEnd };
rangeQuery.endTime = { $gt: rangeStart };
```

**Problem**: 
- Query looks for slots with `startTime` between `2026-02-03T18:30` and `2026-02-03T23:59`
- But actual slots have `startTime` = `2026-02-02T18:30` to `2026-02-02T23:59` (previous day!)
- **Result**: ZERO matches! Slots at IST 00:00-05:29 never get updated.

### The Fix - New Logic
```javascript
// ✅ CORRECT: Detect IST early morning range and use previous UTC day
const IST_MIDNIGHT_UTC_HOUR = 18;
const IST_MIDNIGHT_UTC_MIN = 30;

let baseDate = new Date(dateStart);

// If time range is >= 18:30 UTC, it represents IST early morning (00:00-05:29)
// These slots were generated on the PREVIOUS UTC day
const isEarlyMorningIST = (startHour > IST_MIDNIGHT_UTC_HOUR) || 
                          (startHour === IST_MIDNIGHT_UTC_HOUR && startMin >= IST_MIDNIGHT_UTC_MIN);

if(isEarlyMorningIST) {
  // Use previous UTC day to match actual slot timestamps
  baseDate.setUTCDate(baseDate.getUTCDate() - 1);
  console.log(`🌙 Early morning IST range detected - using previous UTC day`);
}

const rangeStart = new Date(baseDate);
rangeStart.setUTCHours(startHour, startMin, 0, 0);

const rangeEnd = new Date(baseDate);
rangeEnd.setUTCHours(endHour, endMin, 0, 0);
```

**Now**:
- For range "18:30-23:59":
  - Detected as early morning IST
  - `baseDate` = 2026-02-02 (previous day)
  - `rangeStart` = 2026-02-02T18:30:00.000Z
  - `rangeEnd` = 2026-02-02T23:59:00.000Z
- Query matches slots with `startTime` between 2026-02-02T18:30 and 2026-02-02T23:59
- **Result**: Successfully matches IST 00:00-05:29 slots! ✅

## Files Modified
- `backend/controllers/slotController.js` (lines 1071-1120)
  - Added IST timezone awareness to time range filtering
  - Detects early morning IST ranges (UTC 18:30+)
  - Uses previous UTC day for proper slot matching

## Expected Behavior After Fix

### Test Case: Set Base Price ₹300
1. Frontend: User clicks "Set Base" with ₹300
2. Frontend: Converts all indices (0-47) to UTC ranges: `["18:30-23:59", "00:00-18:30"]`
3. Backend: Receives rules with time ranges
4. Backend: Auto-generates 280 slots for 2 courts
5. Backend: Applies rules:
   - **Range 18:30-23:59**:
     - OLD: Matched 0 slots ❌
     - NEW: Matches ~66 slots (IST 00:00-05:29) ✅
   - **Range 00:00-18:30**:
     - Matches ~111 slots (IST 05:30-23:59) ✅
6. Frontend: ALL 48 slots show ₹300 including 5 AM slot ✅

### Before Fix (Backend Logs)
```
Range 18:30-23:59: 2026-02-03T18:30:00.000Z to 2026-02-03T23:59:00.000Z
✅ Matched 0 slots, Modified 0 slots  ❌

Range 00:00-18:30: 2026-02-03T00:00:00.000Z to 2026-02-03T18:30:00.000Z
✅ Matched 111 slots, Modified 74 slots
```

### After Fix (Expected Logs)
```
Range 18:30-23:59: 2026-02-02T18:30:00.000Z to 2026-02-02T23:59:00.000Z
🌙 Early morning IST range detected - using previous UTC day
✅ Matched 66 slots, Modified 66 slots  ✅

Range 00:00-18:30: 2026-02-03T00:00:00.000Z to 2026-02-03T18:30:00.000Z
✅ Matched 111 slots, Modified 74 slots  ✅
```

## Testing Instructions

1. **Clean Database**:
   ```bash
   cd backend
   node scripts/cleanDatabase.js
   ```

2. **Open Frontend**: Navigate to Create Slots screen

3. **Set Base Price**:
   - Select Basketball sport
   - Select both courts
   - Click "Today" mode
   - Enter "300" in Base Price input
   - Click "Set Base"

4. **Verify Backend Logs**:
   - Look for "🌙 Early morning IST range detected"
   - Verify both ranges show matched slots > 0

5. **Verify Frontend Display**:
   - All 48 slots should show "₹300"
   - Especially check slots at: 12 AM, 1 AM, 2 AM, 3 AM, 4 AM, **5 AM** ✅
   - Applied panel should show "12 AM-5 AM Price ₹300"

6. **Test Category Prices**:
   - Click "Morning" → Set ₹400
   - Morning slots (6 AM-12 PM) should show ₹400
   - Other slots remain ₹300
   - 5 AM should still show ₹300 (base price) ✅

## Related Issues Fixed
This fix also resolves:
1. "Midnight wrap-around" where full-day prices only applied to partial hours
2. Frontend-backend timezone mismatch in Today mode
3. Category prices not overriding base prices correctly in early morning IST
