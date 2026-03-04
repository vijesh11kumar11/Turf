# Week Mode vs Today Mode - Comprehensive Analysis

**Date**: February 5, 2026  
**Analysis Scope**: Backend, Frontend, Database layers  
**Primary Question**: Does Week mode store data in DB like Today mode?

---

## 🔍 Executive Summary

| Aspect | Today Mode | Week Mode |
|--------|------------|-----------|
| **DB Storage** | ✅ SlotRule + Slot collections | ✅ SlotRule + Slot collections |
| **Rules Created** | date_start = date_end (1 day) | date_start to date_end (7 days) |
| **Slot Generation** | Via `submit()` hook | Via `submit()` hook |
| **Category Pricing** | ✅ Shares CategoryPricing | ✅ Shares CategoryPricing |
| **Currently in DB** | 10 rules, 560 slots | ❌ 0 rules (not used yet) |

**Verdict**: Week mode IS designed to store in database identically to Today mode. The current database shows no Week mode data because no week rules have been created yet.

---

## 📊 Database Verification Results

```
========================================
CURRENT DATABASE STATE
========================================

SlotRules: 10 total
  - Today Mode Rules (1 day): 10
  - Week Mode Rules (5-7 days): 0
  - Other: 0

Slots: 560 total
  - All for date: 2026-02-05
  - Sports: basketball, badminton
  - Prices: ₹100, ₹300, ₹1000

CategoryPricing: 2 documents
  - basketball: morning/evening discounts
  - badminton: offpeak/evening discounts
```

---

## 🔄 Data Flow Comparison

### Today Mode Flow

```
1. User selects time segments (half-hour grid 0-47)
2. User sets prices/closes segments
3. User clicks "Save & Apply Changes"
   → saveTodayChanges() called
   → Creates SlotRules with date_start = date_end = today
   → POST /owner/slot-rules

4. User clicks "Generate Slots"
   → useSlotGenerationForm.submit()
   → POST /owner/slots/generate
   → Creates Slot documents for single day

5. Data stored in DB:
   - SlotRule (pricing/closing rules)
   - Slot (30/60/120 min bookable segments)
```

### Week Mode Flow

```
1. User enters start date (YYYY-MM-DD)
   → System auto-calculates 7-day range
2. User selects time segments
3. User sets prices/closes segments
4. User clicks "Save & Apply Changes"
   → saveWeekChanges() called
   → Creates SlotRules with date_start to date_end spanning 7 days
   → POST /owner/slot-rules

5. User clicks "Generate Slots"
   → useSlotGenerationForm.submit()
   → POST /owner/slots/generate (mode: 'week')
   → Creates Slot documents for 7 days

6. Data stored in DB:
   - SlotRule (rules span 7 days)
   - Slot (segments for each day in range)
```

---

## 📁 Key Code Files

### Frontend

| File | Today Mode Function | Week Mode Function |
|------|---------------------|-------------------|
| `CreateSlotsScreen.tsx` | `saveTodayChanges()` line 2410 | `saveWeekChanges()` line 1507 |
| `CreateSlotsScreen.tsx` | `stagedToday[]` state | `weekStaged[]` state |
| `CreateSlotsScreen.tsx` | `todaySlots[]` state | `weekSlots[]` state |
| `utils/slots.ts` | `buildTodayRanges()` | (uses local `buildWeekRanges()`) |
| `TodaySlotsPanel.tsx` | UI component | Reused for Week |
| `WeekSlotsPanel.tsx` | N/A | Date range picker UI |
| `useSlotGenerationForm.ts` | `submit()` with mode='today' | `submit()` with mode='week' |

### Backend

| File | Function | Both Modes? |
|------|----------|-------------|
| `slotController.js` | `generateSlots()` | ✅ Uses `mode` param |
| `slotController.js` | `createRules()` | ✅ Stores any rules |
| `slotController.js` | `listRules()` | ✅ Returns all rules |
| `slotGenerationHelper.js` | `performSlotGeneration()` | ✅ Loops dates |

### Database Models

| Model | Today Mode | Week Mode |
|-------|------------|-----------|
| `SlotRule` | date_start = date_end | date_start != date_end |
| `Slot` | Single date | Multiple dates |
| `CategoryPricing` | Shared | Shared |

---

## ⚠️ Key Differences Found

### 1. Timezone Conversion

**Today Mode** (`buildTodayRanges` in `utils/slots.ts`):
```javascript
const timezoneOffsetMinutes = -330; // Hardcoded IST offset
const startUTCMinutes = startLocalMinutes - 330;
```

**Week Mode** (`buildWeekRanges` in `CreateSlotsScreen.tsx`):
```javascript
const timezoneOffsetMinutes = new Date().getTimezoneOffset();
const startUTCMinutes = startLocalMinutes + timezoneOffsetMinutes;
```

⚠️ **Potential Issue**: Today mode uses hardcoded IST (-330 minutes), while Week mode uses browser timezone. This could cause issues for non-IST users.

### 2. Price Data Source

**Today Mode**:
```javascript
body.singleDayPricing = singleDayPricing; // { '30': price, '60': price, '120': price }
```

**Week Mode**:
```javascript
body.patternPricing = patternPricing; // Weekday/weekend/day/evening pattern
body.manageRanges = mr; // Array of hour-by-hour prices
```

### 3. Duration Defaults

**Today Mode**:
```javascript
body.durations = [30, 60, 120]; // Full flexibility
```

**Week Mode**:
```javascript
body.durations = [60, 120]; // No 30-min slots
body.eveningCutoff = '18:00';
body.closeHours = [];
```

---

## 🧪 Verification Scripts Run

### 1. `verifyWeekMode.js` Output

```
SlotRules: 10 total
  - Today Mode Rules: 10
  - Week Mode Rules: 0 ← NOT USED YET

Slots: 560 total
  - All for 2026-02-05

Has Week Mode Rules: ❌ NO
```

---

## 📋 SlotRule Schema Analysis

Both modes use identical schema storage:

```javascript
const SlotRuleSchema = {
  owner: ObjectId,
  turf: ObjectId,
  unit: ObjectId,           // Sport-specific
  sport: String,            // 'basketball', 'badminton'
  mode: String,             // 'today', 'week', 'custom'
  date: Date,               // Single date for today
  action: 'CLOSE' | 'PRICE',
  price: Number,
  date_start: Date,         // TODAY: same day, WEEK: start of 7-day range
  date_end: Date,           // TODAY: same day, WEEK: end of 7-day range
  days_of_week: Number,     // Bitmask (127 = all days)
  time_ranges: [{start, end}],
  priority: Number
}
```

**Key Insight**: The `date_start` and `date_end` fields determine if it's a today (same day) or week (7-day span) rule.

---

## 🎯 Slot Generation Logic

### Backend `generateSlots()` (slotController.js lines 20-280)

```javascript
switch(mode) {
  case 'today': 
    to = new Date(from);  // Same day
    break;
  case 'week': {
    to = new Date(from); 
    to.setDate(to.getDate() + 6);  // 7 days
    break;
  }
}

// Then loops from `from` to `to`, creating Slot documents
for(let day = new Date(from); day <= to; day.setDate(day.getDate() + 1)) {
  // Creates 30/60/120 min slots for each hour
}
```

---

## 📈 Frontend State Management

### Today Mode State

```typescript
const [todaySlots, setTodaySlots] = useState<TodaySlot[]>([]);      // 48 segments
const [todaySelected, setTodaySelected] = useState<number[]>([]);    // Selected indices
const [stagedToday, setStagedToday] = useState<StagedToday[]>([]);   // Pending rules
const [appliedToday, setAppliedToday] = useState<StagedToday[]>([]); // Saved rules
const [todayEditorMode, setTodayEditorMode] = useState<'PRICE'|'CLOSE'|'OPEN'>('PRICE');
```

### Week Mode State

```typescript
const [weekSlots, setWeekSlots] = useState<TodaySlot[]>([]);         // Same structure!
const [weekSelected, setWeekSelected] = useState<number[]>([]);
const [weekStaged, setWeekStaged] = useState<StagedToday[]>([]);
const [weekEditorMode, setWeekEditorMode] = useState<'PRICE'|'CLOSE'|'OPEN'>('PRICE');
const [weekRanges, setWeekRanges] = useState<WeekRange[]>([]);       // Date ranges
const [activeRangeId, setActiveRangeId] = useState<string>();
```

**Note**: Week mode reuses the `TodaySlot` type - same 48 half-hour segment structure.

---

## ✅ Confirmed: Both Modes Store in Database

### Evidence 1: saveWeekChanges() creates rules

```typescript
// CreateSlotsScreen.tsx line 1707
if(finalRules.length){ 
  console.log('📤 Creating rules:', finalRules.length, 'rules');
  await SlotsService.createRules(finalRules);  // ← SAVES TO DB
}
```

### Evidence 2: Backend stores rules identically

```javascript
// slotController.js line 490
const doc = new SlotRule({
  owner: ownerModel._id,
  action: r.action,
  price: r.price,
  date_start: new Date(r.date_start),  // Week: start of 7 days
  date_end: new Date(r.date_end),      // Week: end of 7 days
  // ... same fields for both modes
});
await SlotRule.insertMany(docs);  // ← SAVES TO DB
```

### Evidence 3: Generate creates Slot documents

```javascript
// slotController.js line 222
const stats = await performSlotGeneration({
  owner,
  targetUnits,
  from,   // Week: first day
  to,     // Week: last day (from + 6)
  // ...
});
// Creates Slot documents for each day in range
```

---

## 🚀 Testing Recommendation

To verify Week mode database storage:

1. **Create Week Rules**:
   - Go to CreateSlots → Week mode
   - Enter start date (e.g., 2026-02-09)
   - Select time segments
   - Set prices
   - Click "Save & Apply Changes"

2. **Generate Week Slots**:
   - Click "Generate Slots"

3. **Verify Database**:
   - Run `node verifyWeekMode.js`
   - Should now show Week mode rules with 7-day span

---

## 📝 Conclusion

| Question | Answer |
|----------|--------|
| Does Week mode store in DB? | ✅ **YES** - identical storage pattern |
| Are Week rules currently in DB? | ❌ **NO** - not used yet |
| Same collections as Today? | ✅ **YES** - SlotRule, Slot, CategoryPricing |
| Any storage differences? | Only date range span (1 day vs 7 days) |
| Timezone handling different? | ⚠️ **YES** - potential bug (IST hardcoded vs browser TZ) |

**The Week mode is fully functional for database storage, just hasn't been used in this environment yet.**

---

*Generated: February 5, 2026*
