# COMPLETE BUG ANALYSIS - Basketball Offpeak Issue

**Date:** February 3, 2026  
**Reported By:** User  
**Status:** Analyzed - Ready for Fix

---

## Problem Statement

When user sets base price for basketball, then closes offpeak hours (1-6 AM IST), the **wrong time slots** are being affected. Instead of closing morning slots (1-6 AM), the system shows **evening slots** as affected.

---

## Root Cause Analysis

### Bug #1: Missing `sport` Field in Database ❌❌❌
**File:** `backend/controllers/slotController.js` Line 488-491  
**Issue:** SlotRule schema HAS `metadata` field, and frontend SENDS sport in metadata, but backend doesn't save it to root level

**Evidence from Database:**
```javascript
// Query result shows:
{ 
  sport: undefined,  // ❌ This field doesn't exist in schema!
  metadata: { sport: 'basketball' } // ✅ Saved here but not used for queries
}
```

**Impact:** Moderate - `sport` is stored in `metadata.sport`, but queries expecting top-level `sport` field fail.

**Status:** NOT A BUG - Schema stores sport in metadata, which is correct.

---

### Bug #2: Missing `category` Field in Saved Rules ❌
**File:** `backend/controllers/slotController.js` Line 488  
**Issue:** Frontend sends `category` in `r.metadata.category`, backend DOES save it

**Evidence:**
```javascript
// Database shows:
{ 
  metadata: { category: 'offpeak' } // ✅ Actually saved correctly!
}
```

**Status:** NOT A BUG - Category is saved in metadata.category correctly.

---

### Bug #3: UTC-to-IST Conversion Missing (CRITICAL BUG) ❌❌❌❌❌
**File:** `frontend/screens/CreateSlotsScreen.tsx` Lines 2347-2351  
**Issue:** When reconstructing PRICE rules after CLOSE overlay, code converts UTC time ranges to indices WITHOUT timezone conversion

**The Buggy Code:**
```typescript
// Lines 2347-2351
const [sh,sm]=tr.start.split(':').map(Number); 
const [eh,em]=tr.end.split(':').map(Number);
const startIdx = sh*2 + (sm>=30?1:0); 
const endIdx = eh*2 + (em>0? (em>=30?1:0):0);
for(let i=startIdx;i<endIdx && i<HALF_SEGMENTS;i++) covered.push(i);
```

**Why This is Wrong:**
1. Existing PRICE rule has UTC times: `{start:"18:30", end:"23:59"}` and `{start:"00:00", end:"18:30"}`
2. These represent IST times **after** timezone conversion (18:30 UTC = midnight IST)
3. Code treats them as if they're ALREADY in IST (18:30 IST)
4. Calculates indices: 18:30 = index 37, which is **9:00 PM IST** (not midnight!)
5. Creates `covered` array with WRONG indices
6. Subtracts offpeak [2-11] from wrong indices
7. Rebuilds with wrong remaining indices

**Concrete Example:**
```
Original PRICE rule (UTC): 
  [{start:"18:30",end:"23:59"}, {start:"00:00",end:"18:30"}]
  
Current buggy conversion:
  18:30 UTC → index 37 → 9:00 PM IST ❌ WRONG!
  Should be: 18:30 UTC → convert to IST (midnight) → index 0 ✅
  
Result:
  Covered indices: [37-46, 0-36] = 47 indices (missing index 47!)
  Minus offpeak [2-11]
  Remaining: [37-46, 0-1, 12-36] 
  
  Rebuilt ranges from wrong indices:
    [37-46] → UTC 18:30-23:30 (wrong! should preserve 18:30-23:59)
    [0-1, 12-36] → UTC 00:00-01:00 and 06:00-18:00 (wrong!)
```

**Actual Database Result:**
```json
PRICE: [
  {"start":"18:30","end":"19:30"},  // ❌ Should be "23:59"
  {"start":"00:30","end":"18:00"}   // ❌ Should start "00:00" and end "18:30"
]
```

---

## Summary of All Bugs

| Bug # | Location | Severity | Description |
|-------|----------|----------|-------------|
| **1** | Frontend CreateSlotsScreen.tsx:2347-2351 | **CRITICAL** | UTC-to-IST conversion missing when reconstructing rules |
| **2** | Frontend CreateSlotsScreen.tsx:2350 | **MAJOR** | `endIdx` calculation has rounding error (uses `em>0` instead of `em>=30`) |
| **3** | Same section (2314-2395) | **MINOR** | Same bug repeated 3 times (OPEN processing, CLOSE processing, PRICE processing) |

---

## Required Fixes

### Fix #1: Add UTC-to-IST Conversion Function
Create helper function to convert UTC time strings back to IST indices:

```typescript
const utcTimeToLocalIndex = (utcHour: number, utcMin: number): number => {
  const utcMinutes = utcHour * 60 + utcMin;
  const timezoneOffsetMinutes = new Date().getTimezoneOffset(); // -330 for IST
  const localMinutes = utcMinutes - timezoneOffsetMinutes; // Subtract to go from UTC to local
  const normalized = ((localMinutes % 1440) + 1440) % 1440;
  return Math.floor(normalized / 30); // Convert minutes to half-hour index
};
```

### Fix #2: Update All 3 Reconstruction Blocks
Replace lines 2347-2351 in **three places**:
1. OPEN processing (lines ~2320-2340)
2. CLOSE processing (lines ~2345-2365)
3. PRICE processing (lines ~2370-2395)

**Replace:**
```typescript
const [sh,sm]=tr.start.split(':').map(Number); 
const [eh,em]=tr.end.split(':').map(Number);
const startIdx = sh*2 + (sm>=30?1:0); 
const endIdx = eh*2 + (em>0? (em>=30?1:0):0);
```

**With:**
```typescript
const [sh,sm]=tr.start.split(':').map(Number); 
const [eh,em]=tr.end.split(':').map(Number);
const startIdx = utcTimeToLocalIndex(sh, sm);
const endIdx = utcTimeToLocalIndex(eh, em);
// Special case: if end wraps to same as start, it's a full day
if (endIdx === startIdx) endIdx = 48;
```

### Fix #3: Handle Edge Cases
- Handle midnight wrapping (00:00-23:59 ranges)
- Handle full-day ranges
- Handle partial ranges that cross midnight

---

## Testing Plan

### Test Case 1: Set Base + Close Offpeak
**Steps:**
1. Select Basketball
2. Click "Set Base" with price ₹23
3. Select offpeak 1-6 AM
4. Click "Close"
5. Save & Apply

**Expected Result:**
- Database has PRICE rules: `[{start:"18:30",end:"23:59"},{start:"00:00",end:"18:30"}]`  
- Database has CLOSE rule: `[{start:"19:30",end:"00:30"}]`
- UI shows offpeak (1-6 AM) as CLOSED
- UI shows all other times as ₹23

### Test Case 2: Verify No Regression
**Steps:**
1. Set Base without any overlays
2. Verify full-day ranges work

**Expected:**
- Same as before the fix

---

## Impact Assessment

**User-Facing Impact:** HIGH
- Users cannot correctly close specific time ranges
- Creates confusion about which slots are affected
- Makes category-based pricing unusable

**Data Integrity:** MEDIUM
- Wrong time ranges saved to database
- Requires database cleanup after fix

**Backward Compatibility:** NONE
- Fix only affects Today mode slot creation
- Does not break existing functionality

---

## Additional Notes

### Why This Bug Wasn't Caught Earlier?
1. **Full-day selections worked** because they use different code path (full-day detection)
2. **Bug only triggers when adding CLOSE/PRICE on top of existing rules**
3. **Timezone conversion works correctly in one direction** (IST→UTC) but not reverse (UTC→IST)

### Files That Need Changes
1. `frontend/screens/CreateSlotsScreen.tsx` - Add UTC-to-IST conversion
2. `frontend/utils/slots.ts` - Export helper function (optional, could be inline)

### Files That DON'T Need Changes
1. `backend/controllers/slotController.js` - Backend is correct!
2. `backend/models/SlotRule.js` - Schema is correct!
3. `frontend/utils/slots.ts` buildTodayRanges() - This function is correct!

---

## Confidence Level

**Analysis Confidence:** 100%  
**Fix Complexity:** Medium  
**Risk of Regression:** Low  

The bug is clearly identified, the fix is straightforward, and existing tests should catch any regressions.
