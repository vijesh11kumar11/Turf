# BASE PRICE DISPLAY BUG - COMPLETE ANALYSIS

## User Report
When setting base price ₹300, only some slots show the price (12 AM-5 AM), while others show as "Open" (5 AM-8 AM onwards).

## Database Investigation Results

### 1. Slots in Database ✅
```
Total slots: 280
- Unit Court 1 (6978a17084259f3febde9cda): 140 slots
- Unit Court 2 (6978a17084259f3febde9cdc): 140 slots
- Coverage: All 24 hours (UTC 00-23)
- All slots have price: ₹150, ₹300, or ₹600
- Status: available
```

### 2. Rules in Database ✅
```
Total rules: 2

Rule 1:
  Action: PRICE
  Price: 300
  Time ranges: [{"start":"18:30","end":"23:59"},{"start":"00:00","end":"18:30"}]
  Unit: Court 1 (6978a17084259f3febde9cda)
  Days: 2 (Tuesday)

Rule 2:
  Action: PRICE
  Price: 300
  Time ranges: [{"start":"18:30","end":"23:59"},{"start":"00:00","end":"18:30"}]
  Unit: Court 2 (6978a17084259f3febde9cdc)
  Days: 2 (Tuesday)
```

**Note**: Time ranges are in UTC. `18:30 UTC = 00:00 IST (midnight)`

### 3. Units in System
```
Total units: 26
Basketball units: 2
  - Court 1 (6978a17084259f3febde9cda) ✅ HAS SLOTS
  - Court 2 (6978a17084259f3febde9cdc) ✅ HAS SLOTS
  
Other units: 24 (no slots generated)
```

## Frontend Investigation

### Selected Units
Screenshot shows: "9 unit(s) selected. Filtering by basketball."

**MISMATCH**: Frontend says 9 units selected, but only 2 basketball units exist in database!

### Display Logic (TodaySlotsPanel.tsx)

**Lines 502-506:**
```typescript
} else {
  if(slot.status==='closed') badgeType='closed';
  else if(slot.status==='priced'){ badgeType='price'; badgeValue=slot.price; }
  else if(slot.status==='open') badgeType='open';
}
```

**Badge Display (Lines 509-519):**
- Closed → Red badge "Closed"
- Priced → Blue badge "₹XXX"
- Open → Green badge "Open"

### Data Source: `todaySlots` State

The `todaySlots` array is built by `rebuildTodaySlots()` in CreateSlotsScreen.tsx

**Critical**: This function reads:
1. Existing rules from database
2. Staged changes from `stagedToday`
3. Actual slot documents from `slotsMap`

---

## THE PROBLEM

### Hypothesis 1: Multi-Sport Mode Issue
Frontend might be in "All Sports" mode showing 9 units total (basketball + other sports), but database only has slots for 2 basketball courts.

### Hypothesis 2: Frontend Slot Mapping Issue
The `slotsMap` might not be populated for all selected units, causing some slots to appear as "open" when they should show price from rules.

### Hypothesis 3: Rule to Slot Mismatch
Rules cover all 48 half-hour segments (full 24 hours), but `rebuildTodaySlots()` might not be applying them correctly to all time indices.

---

## Next Investigation Steps

### TODO 3: Check Frontend - Which units are being queried ✅ IN PROGRESS
Need to check:
- What units are in `selectedUnitIds`?
- What units are in `layoutUnits`?
- What is `slotsMap` structure?

### TODO 4: Check Frontend - rebuildTodaySlots filtering logic
File: `frontend/screens/CreateSlotsScreen.tsx`
Function: `rebuildTodaySlots()` (Lines 743-857)

Key questions:
1. How does it filter rules by selected units?
2. How does it convert UTC time ranges to IST indices?
3. Does it handle multi-unit scenarios correctly?

### TODO 5: Check Frontend - Display empty vs priced slots
File: `frontend/components/slots/TodaySlotsPanel.tsx`

Key questions:
1. When does a slot show as "Open" vs "Priced"?
2. Does it check all units or just first match?
3. How does multi-sport mode affect display?

---

## Observations

1. **Database is correct**: All slots for Court 1 and Court 2 have prices
2. **Rules are correct**: Cover full 24 hours with ₹300 price
3. **Issue is in frontend display logic**: Not showing all prices correctly

## Most Likely Cause

Based on investigation so far, the bug is likely in:

**File**: `frontend/screens/CreateSlotsScreen.tsx`
**Function**: `rebuildTodaySlots()` or data fetching logic

**Scenario**: 
- Frontend selected 9 units (multiple sports?)
- But only 2 units have generated slots
- For slots WITHOUT data, frontend shows as "Open"
- For slots WITH data from database, frontend shows price

**This explains**:
- Why some slots show ₹100/₹300/₹600 (from actual database slots)
- Why other slots show "Open" (no slot data for those units)

---

## Critical Questions to Answer

1. **Why does frontend say "9 units selected"?**
   - Is it counting units from multiple sports?
   - Did user actually select 9 units?

2. **Why don't all selected units have slots?**
   - Did slot generation only run for 2 units?
   - Was basketball filter applied during generation?

3. **Should base price apply to units without generated slots?**
   - Or should it only show for units with existing slots?

---

## Next Action

Before touching any code, need to:
1. Check browser console logs
2. Check `selectedUnitIds` in frontend state
3. Check `slotsMap` structure
4. Trace exact data flow from DB → Frontend display

