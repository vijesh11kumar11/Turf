# Week Mode Stale State Debug Session

## Session Overview
**Date**: February 24, 2026  
**Primary Issue**: When applying category pricing in Week mode, previously set CLOSE states are being lost (slots turn from closed back to open/priced)

---

## Problem Description

### User Workflow That Fails
1. User sets **Base Price** (e.g., ₹600) → All 48 half-hour slots get priced ✅
2. User clicks **Off Peak** (or Evening) → Selects hours 2-11 (or 36-47 + 0-1)
3. User clicks **Close** → Those slots show as closed ✅
4. User clicks **Morning** (or another category) → Selects hours 12-23
5. User enters price and clicks **Set Base** → Morning gets priced BUT **Off Peak/Evening slots lose their CLOSE state and become OPEN**

### Sports Tested
- Basketball
- Badminton
- Same issue occurs across all sports

---

## Technical Architecture

### Key Files
1. **CreateSlotsScreen.tsx** (`frontend/screens/CreateSlotsScreen.tsx`)
   - Main screen for slot management
   - Contains Week mode logic
   - ~5500 lines

2. **TodaySlotsPanel.tsx** (`frontend/components/slots/TodaySlotsPanel.tsx`)
   - Reusable component for slot timeline UI
   - Used by both Today and Week modes
   - Contains category buttons (Off Peak, Morning, Afternoon, Evening)

3. **WeekDashboardPanel.tsx** (`frontend/components/dashboard/WeekDashboardPanel.tsx`)
   - Dashboard view for week configurations
   - Newly created with week list + detail views

### Key State Variables
```typescript
// Week mode state
const [weekRanges, setWeekRanges] = useState<WeekRange[]>([]);
const [weekSlots, setWeekSlots] = useState<TodaySlot[]>([]);
const [weekStaged, setWeekStaged] = useState<StagedToday[]>([]);
const [weekSelected, setWeekSelected] = useState<number[]>([]);
const [activeRangeId, setActiveRangeId] = useState<string|null>(null);

// WeekRange structure
interface WeekRange {
  id: string;
  startDate: string;
  endDate: string;
  hourStates: { [hour: number]: HourState };  // Source of truth for staged changes
  lockedSports?: string[];
}

// HourState structure
interface HourState {
  close?: boolean;
  prices?: { '60': string };
  sport?: string;
}
```

### Data Flow
1. **hourStates** (in `weekRanges`) = Source of truth for pending changes
2. **weekSlots** = Visual representation for UI timeline
3. **weekStaged** = Array of staged changes for save operation
4. On save, `weekStaged` is processed to create SlotRule documents in MongoDB

---

## Bugs Found & Fixed

### Bug 1: Mode Field Not Set
**Location**: `CreateSlotsScreen.tsx` - `saveWeekChanges()`  
**Problem**: SlotRules were being saved without `mode: 'week'` field  
**Fix**: Added `mode: 'week'` to all rule creation objects

### Bug 2: Week Rebuild Not Filtering by Mode  
**Location**: `CreateSlotsScreen.tsx` - Week rebuild useEffect (~line 3740)  
**Problem**: The `includeRule()` function wasn't filtering by `mode === 'week'`, so Today/Custom mode rules could appear in Week view  
**Fix**: Added mode check:
```javascript
if(r.mode && r.mode !== 'week') {
  console.log('      ❌ Mode is not week:', r.mode);
  return false;
}
```

### Bug 3: quickCloseAllWeek Closed ALL Hours
**Location**: `CreateSlotsScreen.tsx` - `quickCloseAllWeek()` (~line 1383)  
**Problem**: When clicking "Close" button, it closed ALL 48 hours instead of just selected hours  
**Old Code**:
```javascript
for(let i=0; i<HALF_SEGMENTS; i++) {
  hs[i] = { close: true, sport: currentSport };
}
```
**Fix**: Now respects `weekSelected` array and creates staged entries:
```javascript
const hoursToClose = weekSelected.length > 0 
  ? weekSelected 
  : weekSlots.filter(s => s.status !== 'closed').map(s => s.idx);
```

### Bug 4: quickOpenAllWeek Cleared ALL hourStates
**Location**: `CreateSlotsScreen.tsx` - `quickOpenAllWeek()` (~line 1430)  
**Problem**: Clicking "Open" cleared entire hourStates object  
**Fix**: Now only removes hourStates for selected hours

### Bug 5: quickSetBasePriceWeek Stale Closure (MAIN BUG)
**Location**: `CreateSlotsScreen.tsx` - `quickSetBasePriceWeek()` (~line 1477)  
**Problem**: This function read `weekSlots` from closure to determine which hours to price:
```javascript
const openSegs = weekSlots.filter(s=> s.status!=='closed').map(s=> s.idx);
```
Since React state updates are async, `weekSlots` could be stale (not reflecting recent CLOSE operations), causing CLOSE states to be overwritten with PRICE.

**Fix Applied**: Use functional update to read from `hourStates` (always up-to-date):
```javascript
setWeekRanges(prev => {
  const currentRange = prev.find(r => r.id === activeRange.id);
  // Read CLOSE states from currentRange.hourStates, not weekSlots
  for (let i = 0; i < HALF_SEGMENTS; i++) {
    const state = hs[i];
    if (state?.close && (!state.sport || state.sport === currentSport)) {
      continue; // Skip closed hours
    }
    hoursToPrice.push(i);
  }
  // ...
});
```

---

## Current Status (Still Broken)

Despite all fixes, the CLOSE state is STILL being lost. The issue persists.

### Most Recent Test Results
1. Clean database
2. Set base price 500 → All slots priced ✅
3. Click Off Peak → Select hours 2-11
4. Click Close → Off Peak shows closed ✅
5. Click Evening → Select hours 36-47 + 0-1
6. Enter price, click button → **Off Peak loses CLOSE, becomes OPEN** ❌

---

## Suspected Root Causes (Unresolved)

### Hypothesis 1: setWeekStaged Overlap Logic
**Location**: `CreateSlotsScreen.tsx` - `addStagedWeek()` (~line 1209)

The overlap cleanup logic might be incorrectly removing CLOSE entries:
```javascript
setWeekStaged(prev => {
  const updated: StagedToday[] = [];
  prev.forEach(entry => {
    if(action === 'PRICE' && entry.action === 'CLOSE'){
      // This carves out hours from CLOSE entries when PRICE is applied
      const remaining = entry.hours.filter(h => !hourSet.has(h));
      if(remaining.length){
        updated.push({ ...entry, hours: remaining, ... });
      }
      // If remaining.length === 0, the CLOSE entry is DROPPED entirely
    }
  });
});
```

**Concern**: If Morning and Off Peak hour ranges don't overlap, why would this remove CLOSE entries? Unless there's an issue with how `hourSet` is computed or the hours arrays.

### Hypothesis 2: Weekend/Evening Hour Range Issue
**Location**: Various places

Evening range is non-contiguous: `[36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 0, 1]`

Could this wrap-around cause issues in:
- `contiguousGroups()` function
- `buildWeekRanges()` function  
- Time range calculations

### Hypothesis 3: useEffect Rebuild Overwriting hourStates
**Location**: `CreateSlotsScreen.tsx` - Week rebuild useEffect (~line 3696)

This useEffect runs when dependencies change:
```javascript
useEffect(()=> {
  // ... rebuilds weekSlots from existingRules + hourStates
  setWeekSlots(base);
}, [mode, startDate, computedWeekEnd, existingRules, layoutEnabled, selectedUnitIds.join(','), layoutUnits, selectedSports, sportKey, weekRanges, activeRangeId]);
```

**Concern**: If `weekRanges` triggers this useEffect, it might rebuild `weekSlots` and lose pending visual states. Need to check if the hourStates overlay is working correctly.

### Hypothesis 4: Race Condition Between State Updates
Multiple `setState` calls happen in sequence:
1. `setWeekRanges()` - updates hourStates
2. `setWeekSlots()` - updates visual state
3. `setWeekStaged()` - updates staged entries

These are async and may not complete in order, causing stale reads.

---

## Files Modified in This Session

### CreateSlotsScreen.tsx
1. Added `mode: 'week'` to all rule objects in `saveWeekChanges()`
2. Added mode filter in `includeRule()` function
3. Added mode filter in `deleteAllWeekRules()`
4. Added mode filter in existing rules processing (3 places)
5. Rewrote `quickCloseAllWeek()` to respect selection and create staged entries
6. Rewrote `quickOpenAllWeek()` to respect selection and create staged entries
7. Rewrote `quickSetBasePriceWeek()` to use functional updates and skip closed hours

### WeekDashboardPanel.tsx
1. Created new component with week list view (default) and detail view (on click)
2. Added search by date functionality
3. Added sport badges and statistics per week

---

## Key Functions to Investigate

### 1. addStagedWeek() - Line ~1147
- Handles CLOSE, PRICE, OPEN actions
- Updates weekStaged with overlap cleanup
- Updates hourStates
- Updates weekSlots visually

### 2. quickSetBasePriceWeek() - Line ~1477  
- Sets base price for all open hours
- Should skip closed hours
- Recently fixed to use functional update

### 3. quickCloseAllWeek() - Line ~1383
- Closes selected hours
- Creates staged entry
- Updates hourStates and weekSlots

### 4. Week rebuild useEffect - Line ~3696
- Rebuilds weekSlots from existingRules + hourStates overlay
- Runs on many dependency changes
- Could be overwriting visual state

### 5. saveWeekChanges() - Line ~1668
- Processes weekStaged to create rules
- Handles carve-outs for overlapping rules
- Creates/deletes SlotRule documents

---

## Database Schema Reference

### SlotRule Model
```javascript
{
  _id: ObjectId,
  mode: 'today' | 'week' | 'custom',  // Recently added
  action: 'PRICE' | 'CLOSE' | 'OPEN',
  price: Number,
  date_start: Date,
  date_end: Date,
  days_of_week: Number,  // Bitmask: Mon=1, Tue=2, ..., Sun=64
  time_ranges: [{ start: String, end: String }],
  unit: ObjectId,  // Reference to Unit
  metadata: { sport: String, category: String },
  exclusions: [Date]
}
```

---

## Debug Commands

### Check Database Rules
```bash
cd football-turf-/backend && node -e "
const mongoose = require('mongoose');
require('./models/SlotRule');
const SlotRule = mongoose.model('SlotRule');

mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db').then(async () => {
  const rules = await SlotRule.find().lean();
  console.log('Total rules:', rules.length);
  rules.forEach(r => {
    console.log('---');
    console.log('Action:', r.action, 'Mode:', r.mode);
    console.log('Price:', r.price);
    console.log('Time ranges:', JSON.stringify(r.time_ranges));
  });
  mongoose.disconnect();
});
"
```

### Clean Database
```bash
node -e "
const mongoose = require('mongoose');
require('./models/SlotRule');
const SlotRule = mongoose.model('SlotRule');

mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db').then(async () => {
  const result = await SlotRule.deleteMany({});
  console.log('Deleted', result.deletedCount, 'rules');
  mongoose.disconnect();
});
"
```

---

## Recommended Next Steps

1. **Add Console Logging**: Put detailed logs in `addStagedWeek()` to trace exactly what happens when:
   - Off Peak CLOSE is applied
   - Morning PRICE is applied  
   - See what `hourSet` contains, what entries are in `prev`, and what gets pushed to `updated`

2. **Check hourStates After Each Action**:
   ```javascript
   console.log('hourStates after action:', JSON.stringify(currentRange.hourStates));
   ```

3. **Verify useEffect Isn't Resetting State**: Add log at start of rebuild useEffect to see when it runs and what it receives

4. **Test with Simple Case**: 
   - Use only 2 adjacent time blocks (e.g., 6 AM and 7 AM)
   - Close 6 AM, Price 7 AM
   - See if 6 AM stays closed

5. **Check for Component Re-renders**: The issue might be a React re-render that resets state

---

## Environment

- **Frontend**: React Native (Expo) - Web build at localhost:8081
- **Backend**: Node.js/Express at localhost:5000
- **Database**: MongoDB at localhost:27017/football-turf-db
- **Current CWD**: `C:/Users/vijes/Music/turf application/football-turf-/backend`

---

## Summary

The core issue is that **CLOSE states are being lost when subsequent PRICE operations are applied** to different time blocks. Despite fixing multiple stale closure issues and functional update patterns, the bug persists.

The most likely remaining causes are:
1. The overlap cleanup logic in `setWeekStaged` 
2. A React re-render/useEffect that rebuilds weekSlots
3. Some interaction between multiple rapid state updates

The fix needs to ensure that when PRICE is applied to Morning (12-23), it does NOT touch Off Peak (2-11) hourStates entries that have `close: true`.
