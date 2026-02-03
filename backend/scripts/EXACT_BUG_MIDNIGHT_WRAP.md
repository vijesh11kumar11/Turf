# 🔴 EXACT BUG FOUND - BASE PRICE PARTIAL APPLICATION

## The Problem (User's Words)
"I entered 350 and clicked set base but that price is only applied to 12 AM to 4:30 AM but instead it should apply to all the slots"

## What Happened

### User Actions:
1. Selected basketball sport
2. Selected units (9 units according to UI)
3. Entered ₹300 in base price input
4. Clicked "Set Base" button
5. Clicked "Save & Apply Changes"

### Expected Result:
- All 48 half-hour slots (12 AM - 12 AM) should show ₹300 price

### Actual Result:
- Only slots 12 AM - 5 AM show ₹300 (indices 0-10, ~11 slots)
- Rest of slots (5 AM - 12 AM) show as "Open" (green)

---

## Database Investigation Results

### Slots in Database:
```
Total: 280 slots
- Court 1: 140 slots (all hours)
- Court 2: 140 slots (all hours)
- All have prices: ₹150, ₹300, or ₹600
- Status: available
```

### Rules in Database:
```
Total: 2 rules

Both rules:
  Action: PRICE
  Price: 300
  Time ranges: [
    {"start":"18:30","end":"23:59"},  // UTC 18:30-23:59 = IST 00:00-05:29
    {"start":"00:00","end":"18:30"}   // UTC 00:00-18:30 = IST 05:30-00:00
  ]
  Units: Court 1 and Court 2 only
  Days: 2 (Tuesday)
```

**CRITICAL**: Rules cover FULL 24 hours but time ranges are split at UTC 18:30 (IST midnight)!

---

## Root Cause Analysis

### Issue 1: Time Range Split
When frontend converts IST indices [0-47] to UTC time ranges using `buildTodayRanges()`, it creates:
```json
[
  {"start": "18:30", "end": "23:59"},
  {"start": "00:00", "end": "18:30"}
]
```

This is CORRECT for backend storage. Backend processes both ranges correctly.

### Issue 2: Frontend Display Logic
File: `frontend/screens/CreateSlotsScreen.tsx`
Function: `rebuildTodaySlots()` Lines 795-839

**The Bug**:
```typescript
// Line 795-811: Multi-sport mode
const ranges = r.time_ranges;
ranges.forEach((tr:any)=> {
  const istStart = convertUTCTimeToIST(tr.start);  // "18:30" → "00:00"
  const istEnd = convertUTCTimeToIST(tr.end);      // "23:59" → "05:29"
  
  const [sh,sm]=istStart.split(':').map(Number);
  const [eh,em]=istEnd.split(':').map(Number);
  const startIdx = sh*2 + (sm>=30?1:0);  // 0*2 + 0 = 0
  const endIdx = eh*2 + (em>0? (em>=30?1:0):0);  // 5*2 + 1 = 11
  
  // Applies to indices 0-10 (12 AM - 5:30 AM) ✅
  for(let i=startIdx; i<endIdx && i<HALF_SEGMENTS; i++){
    base[i].status='priced';
    base[i].price=r.price;
  }
});
```

Then the SECOND range:
```typescript
// "00:00" → "05:30" IST
// "18:30" → "00:00" IST
startIdx = 5*2 + 1 = 11
endIdx = 0*2 + 0 = 0

// Loop: for(let i=11; i<0; ...)  ❌ NEVER EXECUTES!
```

**THE BUG IS EXACTLY HERE!**

When `endIdx < startIdx`, the loop doesn't execute! This happens for the second time range `{"start":"00:00","end":"18:30"}` which converts to IST `"05:30" - "00:00"` (wraps around midnight).

---

## Why This Happens

The `buildTodayRanges()` function correctly splits full-day ranges at midnight:
- Range 1: IST 00:00-05:29 → UTC 18:30-23:59 ✅
- Range 2: IST 05:30-23:59 → UTC 00:00-18:29 ✅

But `rebuildTodaySlots()` processes them as:
- Range 1: UTC 18:30-23:59 → IST 00:00-05:29 → indices 0-10 ✅
- Range 2: UTC 00:00-18:29 → IST 05:30-23:59 → indices 11-47... 
  **BUT** endIdx (0) < startIdx (11) so loop SKIPS! ❌

---

## The Exact Bug Location

**File**: `frontend/screens/CreateSlotsScreen.tsx`
**Lines**: 797-811 (multi-sport mode) and 827-839 (single sport mode)

**Problem Code**:
```typescript
ranges.forEach((tr:any)=> {
  const istStart = convertUTCTimeToIST(tr.start);
  const istEnd = convertUTCTimeToIST(tr.end);
  
  const [sh,sm]=istStart.split(':').map(Number);
  const [eh,em]=istEnd.split(':').map(Number);
  const startIdx = sh*2 + (sm>=30?1:0);
  const endIdx = eh*2 + (em>0? (em>=30?1:0):0);
  
  // ❌ BUG: This doesn't handle wrap-around (endIdx < startIdx)
  for(let i=startIdx; i<endIdx && i<HALF_SEGMENTS; i++){
    base[i].status='priced';
  }
});
```

**What Happens**:
- Range `{"start":"00:00","end":"18:30"}` UTC
- Converts to IST: `"05:30" - "00:00"`  
- startIdx = 11 (5:30 AM)
- endIdx = 0 (midnight)
- Loop condition: `i=11; i<0` → FALSE, never executes!
- Slots 11-47 (5:30 AM - 12 AM) remain `status:'open'` ❌

---

## Why Only First Range Works

The first range `{"start":"18:30","end":"23:59"}`:
- Converts to IST: `"00:00" - "05:29"`
- startIdx = 0
- endIdx = 11
- Loop: `for(i=0; i<11; ...)` ✅ WORKS!
- Slots 0-10 get `status='priced'` ✅

---

## The Fix

Need to handle wrap-around when `endIdx <= startIdx`:

```typescript
if (endIdx <= startIdx) {
  // Wrap-around case: e.g., 11 PM - 2 AM
  // Apply from startIdx to end of day (47)
  for(let i=startIdx; i<HALF_SEGMENTS; i++){
    base[i].status='priced';
    base[i].price=r.price;
  }
  // Then apply from start of day (0) to endIdx
  for(let i=0; i<endIdx; i++){
    base[i].status='priced';
    base[i].price=r.price;
  }
} else {
  // Normal case
  for(let i=startIdx; i<endIdx; i++){
    base[i].status='priced';
    base[i].price=r.price;
  }
}
```

---

## Summary

**Bug**: `rebuildTodaySlots()` doesn't handle time ranges that wrap around midnight
**Location**: Lines 797-811, 827-839 in CreateSlotsScreen.tsx  
**Impact**: Only first time range segment gets applied, second segment is ignored
**User sees**: Partial price application (only 12 AM-5 AM shows ₹300)
**Expected**: All slots (12 AM-12 AM) should show ₹300

**This is 100% the exact bug causing the issue!**

