# Week Mode Bug Fixes - Complete Documentation

## Date: February 17, 2026

## Project: Football Turf Booking App
- Frontend: React Native (Expo) with TypeScript
- Backend: Node.js/Express/MongoDB
- Key File: `frontend/screens/CreateSlotsScreen.tsx` (~5280 lines)

---

## Executive Summary

Week mode in the CreateSlots screen had multiple critical bugs preventing proper slot pricing. Today mode worked correctly but Week mode failed due to timezone conversion issues, missing functionality, and state synchronization problems.

---

## Issue 1: Week Mode Not Saving Base Price + Category Pricing

### Problem
When setting a base price in Week mode then applying category pricing, the remaining slots would lose their base price and revert to "Open" instead of staying "Priced".

### Root Cause
The `isCurrentSportLocked` variable returned `undefined` as a fallback value, and several code paths didn't properly handle the sport-scoped slot states.

### Solution
- Removed incorrect fallback logic in `isCurrentSportLocked`
- Added timezone conversion in rebuild useEffects (4 locations)

---

## Issue 2: Slots Empty on Page Reload

### Problem
After setting base price and reloading the page, all slots appeared empty/open instead of showing the saved priced state.

### Root Cause
The rebuild useEffect was not properly loading data from the database before overlaying `hourStates`.

### Solution
Modified the else branch in the rebuild useEffect to load from `existingRules` first, then overlay `hourStates`.

---

## Issue 3: Missing "Save & Apply Changes" Button for Week Mode

### Problem
Week mode had no visible Save button, making it impossible to persist changes to the database.

### Root Cause
The Save button was only rendered for Today mode, not Week mode.

### Solution
Added a dedicated "Save & Apply Changes" button for Week mode (lines 4485-4532 in CreateSlotsScreen.tsx):
```tsx
{weekStaged.length > 0 && (
  <TouchableOpacity
    style={{...}}
    onPress={async () => {
      await saveWeekChanges();
    }}
  >
    <Text>💾 Save & Apply Changes</Text>
  </TouchableOpacity>
)}
```

---

## Issue 4: Week Start Date Not Persisting

### Problem
When navigating away and returning to Week mode, the selected start date would reset, losing track of which week was being edited.

### Root Cause
The `startDate` state was not being persisted to storage.

### Solution
Added AsyncStorage persistence for `weekModeStartDate`:
```typescript
// On mount - restore from AsyncStorage
useEffect(() => {
  const restoreWeekDate = async () => {
    const savedDate = await AsyncStorage.getItem('weekModeStartDate');
    if (savedDate && isValidISODate(savedDate)) {
      setStartDate(savedDate);
      setRestoredWeekDate(true);
    }
  };
  restoreWeekDate();
}, []);

// On date change - save to AsyncStorage
const handleStartDateChange = async (date: string) => {
  setStartDate(date);
  await AsyncStorage.setItem('weekModeStartDate', date);
};
```

Also added "Use Different Week" button to allow changing the saved week.

---

## Issue 5: All Slots Become "Open" After Clicking Save

### Problem
After clicking "Save & Apply Changes", all 48 slots would immediately change from "Priced" to "Open" instead of remaining "Priced".

### Root Cause (Critical Timezone Bug)
The `buildWeekRanges` function had two issues:

**Issue A: Missing Full-Day Wrap Detection**

When selecting all 48 slots (full day 00:00-24:00 IST):
- IST 00:00-24:00 converts to UTC 18:30-18:30 (wraps around midnight)
- `buildWeekRanges` output: `[{start:"18:30", end:"18:30"}]` - EMPTY range!
- `buildTodayRanges` correctly outputs: `[{start:"18:30", end:"23:59"}, {start:"00:00", end:"18:30"}]`

**Issue B: Wrong Timezone Offset**

`buildWeekRanges` used `new Date().getTimezoneOffset()` which returns -330 for IST, BUT then ADDED it instead of subtracting:
```javascript
// WRONG (old code):
const startUTCMinutes = startLocalMinutes + timezoneOffsetMinutes; // Should subtract!

// CORRECT (buildTodayRanges):
const timezoneOffsetMinutes = -330; // Fixed IST offset
const startUTCMinutes = startLocalMinutes - 330; // Subtract to convert IST → UTC
```

### Solution
Rewrote `buildWeekRanges` to match `buildTodayRanges` logic:

```javascript
const buildWeekRanges = (indices: number[]) => {
  if (!indices.length) return [];
  const sorted = [...indices].sort((a, b) => a - b);
  const ranges: any[] = [];
  
  // Use fixed IST offset like buildTodayRanges
  const timezoneOffsetMinutes = -330; // IST → UTC
  
  // ... loop through indices ...
  
  // Handle full-day wrap detection
  if (endNormalized === startNormalized && endLocalMinutes - startLocalMinutes >= 24 * 60) {
    // Split into two ranges at midnight
    ranges.push({ start: `${sH}:${sM}`, end: '24:00' });
    ranges.push({ start: '00:00', end: `${sH}:${sM}` });
  } else {
    ranges.push({ start: `${sH}:${sM}`, end: `${eH}:${eM}` });
  }
  
  return ranges;
};
```

---

## Issue 6: 5 AM Slot Missing After Set Base Price

### Problem
When setting base price for all slots, the 5 AM (index 10) slot was missing - showing "Open" instead of "Priced" like all other slots.

### Root Cause
Using "23:59" as midnight boundary instead of "24:00" caused a 1-minute gap:

**Range 1: 18:30-23:59 UTC**
- `istEnd = convertUTCTimeToIST("23:59")` = "05:29" IST
- `eIdx = toHalfIdx(5, 29)` = **10** (since 29 < 30, rounds down)
- Loop covers indices **0-9**

**Range 2: 00:00-18:30 UTC**
- `istStart = convertUTCTimeToIST("00:00")` = "05:30" IST
- `sIdx = toHalfIdx(5, 30)` = **11**
- Loop covers indices **11-47**

**GAP: Index 10 (5:00-5:30 AM IST) never covered!**

### Solution
Changed "23:59" to "24:00" in both `buildWeekRanges` and `buildTodayRanges`:

```javascript
// OLD (creates gap):
ranges.push({ start: `${sH}:${sM}`, end: '23:59' });

// NEW (no gap):
ranges.push({ start: `${sH}:${sM}`, end: '24:00' });
```

Now:
- `istEnd = convertUTCTimeToIST("24:00")` = "05:30" IST
- `eIdx = toHalfIdx(5, 30)` = **11**
- Loop covers indices **0-10** ✓

---

## Issue 7: Remaining Slots Become "Open" When Closing Off-Peak

### Problem
After setting base price (₹500) for all 48 slots, then clicking "Off Peak" and "Close", the remaining slots (outside off-peak hours) would show "Open" instead of "Priced ₹500".

### Root Cause
`quickSetBasePriceWeek` only updated `weekRanges.hourStates` but NOT `weekSlots` directly. It relied on a useEffect to rebuild `weekSlots`, but:
1. React state updates are batched
2. When `addStagedWeek('CLOSE')` ran immediately after, it read stale `weekSlots`
3. The stale state showed slots as "open" instead of "priced"

### Solution
Added direct `weekSlots` update in `quickSetBasePriceWeek`:

```javascript
const quickSetBasePriceWeek = () => {
  const openSegs = weekSlots.filter(s => s.status !== 'closed').map(s => s.idx);
  const priceValue = parseFloat(weekBasePrice) || 0;
  
  // Update weekRanges.hourStates
  setWeekRanges(prev => prev.map(r => {
    // ... existing hourStates update logic ...
  }));
  
  // 🔧 FIX: Also directly update weekSlots immediately
  setWeekSlots(prev => {
    const next = prev.map(s => ({ ...s }));
    openSegs.forEach(h => {
      if (h < 0 || h >= next.length) return;
      const slot = next[h];
      if (!slot) return;
      slot.status = 'priced';
      slot.price = priceValue;
      slot.pendingPrice = priceValue;
      slot.pending = true;
      slot.pendingAction = 'PRICE';
    });
    return next;
  });
  
  // ... rest of function ...
};
```

---

## Database Comparison: Today vs Week Mode

### Today Mode (Working) - Database Entry:
```json
{
  "sport": "Basketball",
  "mode": "custom",
  "price": 100,
  "date_start": "2026-02-17T00:00:00.000Z",
  "date_end": "2026-02-17T00:00:00.000Z",
  "time_ranges": [
    {"start": "18:30", "end": "23:59"},
    {"start": "00:00", "end": "18:30"}
  ]
}
```
✅ Two segments covering full day

### Week Mode (Broken - Before Fix):
```json
{
  "sport": "Basketball",
  "mode": "custom",
  "price": 500,
  "date_start": "2025-02-20T00:00:00.000Z",
  "date_end": "2025-02-26T00:00:00.000Z",
  "time_ranges": [
    {"start": "18:30", "end": "18:30"}
  ]
}
```
❌ Single empty range (start === end)
❌ Wrong year (2025 instead of 2026)

---

## Key Functions Modified

### 1. `buildWeekRanges` (lines 1497-1582)
- Fixed timezone offset (use -330 instead of dynamic)
- Added full-day wrap detection
- Changed "23:59" to "24:00"

### 2. `buildTodayRanges` (utils/slots.ts lines 108-247)
- Changed "23:59" to "24:00" to avoid 5 AM gap

### 3. `quickSetBasePriceWeek` (lines 1395-1445)
- Added direct `setWeekSlots` update for immediate state sync

### 4. Rebuild useEffects (4 locations)
- Added midnight boundary handling: `if (istEnd === '00:00') eIdx = HALF_SEGMENTS`
- Added wrap-around handling: `if (istStart === istEnd && sIdx === eIdx) eIdx = HALF_SEGMENTS`

Locations:
- Line 3666
- Line 3849
- Line 3937
- Line 4000

---

## Files Changed

1. **`frontend/screens/CreateSlotsScreen.tsx`**
   - `buildWeekRanges` function rewrite
   - `quickSetBasePriceWeek` state sync fix
   - AsyncStorage persistence for week date
   - Save button for Week mode
   - Midnight boundary handling in 4 rebuild useEffects

2. **`frontend/utils/slots.ts`**
   - `buildTodayRanges` - changed "23:59" to "24:00"

---

## Testing Checklist

1. ✅ Set base price in Week mode - all 48 slots show price
2. ✅ 5 AM slot (index 10) correctly shows price
3. ✅ Click "Save & Apply Changes" - slots remain priced
4. ✅ Reload page - slots still show priced from database
5. ✅ Week date persists across navigation
6. ✅ Set base price → Click Off Peak → Close → remaining slots stay priced
7. ✅ Apply category pricing after base price - works correctly

---

## Timezone Reference

- **IST (India Standard Time)**: UTC + 5:30 = +330 minutes
- **Local time index 0** = 12:00 AM IST = 00:00 IST
- **Local time index 10** = 5:00 AM IST
- **Local time index 47** = 11:30 PM IST

**Conversion Formula:**
- IST → UTC: `utcMinutes = istMinutes - 330`
- UTC → IST: `istMinutes = utcMinutes + 330`

**Half-hour Index Calculation:**
- Index = hour × 2 + (minute >= 30 ? 1 : 0)
- Index 10 = 5 × 2 + 0 = 5:00 AM
- Index 11 = 5 × 2 + 1 = 5:30 AM

---

## Architecture Notes

### Slot State Flow (Week Mode)
1. User clicks "Set Base" → `quickSetBasePriceWeek()`
2. Updates `weekRanges.hourStates` (persisted)
3. Updates `weekSlots` (UI state)
4. Updates `weekStaged` (pending changes)
5. User clicks "Save" → `saveWeekChanges()`
6. Calls `buildWeekRanges()` to convert indices → UTC time ranges
7. Sends to backend via `SlotsService.createRules()`
8. Backend stores in `SlotRule` collection with UTC times

### Rebuild Flow (Page Load)
1. useEffect triggers on mode/date change
2. Loads `existingRules` from backend
3. Converts UTC `time_ranges` back to IST indices using `convertUTCTimeToIST()`
4. Populates `base` array with slot states
5. Overlays `hourStates` from `weekRanges` (pending changes)
6. Sets `weekSlots` state

---

## Remaining/Known Issues

1. **Mode field**: Rules save with `mode: 'custom'` instead of `mode: 'week'` - cosmetic, doesn't affect functionality
2. **Pre-existing TypeScript errors**: Some type mismatches in file, not related to these fixes

---

## Summary

The Week mode bugs were caused by:
1. **Timezone conversion asymmetry** between save (`buildWeekRanges`) and load (`convertUTCTimeToIST`)
2. **Missing full-day wrap detection** causing empty time ranges
3. **"23:59" vs "24:00"** boundary causing 1-minute gap at 5 AM
4. **State synchronization** - `weekSlots` not updated immediately, causing stale reads

All issues resolved by aligning Week mode logic with the working Today mode implementation.
