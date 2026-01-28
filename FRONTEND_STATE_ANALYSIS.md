# 📊 FRONTEND STATE vs DATABASE - Complete Analysis

## Current Date: January 27, 2026

---

## 🔴 PROBLEM STATEMENT
**SlotRule** (DB) and **Slot** (DB) are NOT synced. Frontend creates/edits rules but doesn't update existing Slot documents!

---

## 📋 FRONTEND STATE - Complete List

### **CATEGORY 1: TODAY MODE STATE** ❌ NOT IN DB

#### **A. Slot Visualization (48 half-hour segments)**
```typescript
const [todaySlots, setTodaySlots] = useState<TodaySlot[]>([
  { idx: 0, status: 'open' },        // 12:00 AM - 12:30 AM
  { idx: 1, status: 'priced', price: 600 },  // 12:30 AM - 1:00 AM
  { idx: 28, status: 'closed' },     // 2:00 PM - 2:30 PM
  // ... 48 total segments
]);
```
**What it stores:**
- Visual timeline state (green/red/orange bars)
- Pending changes before save
- **NOT saved to DB until "Save" clicked**

---

#### **B. Staged Rules (Pending Changes)**
```typescript
const [stagedToday, setStagedToday] = useState<StagedToday[]>([
  {
    id: "temp_1",
    hours: [28, 29, 30, 31],  // 2 PM - 4 PM
    action: "PRICE",
    price: 600,
    scopeLabel: "2 PM-4 PM Price ₹600"
  },
  {
    id: "temp_2",
    hours: [32, 33],  // 4 PM - 5 PM
    action: "CLOSE",
    scopeLabel: "4 PM-5 PM Closed"
  }
]);
```
**What it stores:**
- Temporary rules before clicking "Save"
- **Cleared after save → Becomes SlotRule in DB**

---

#### **C. Applied Rules (After Save)**
```typescript
const [appliedToday, setAppliedToday] = useState<StagedToday[]>([
  {
    id: "rule_abc123",
    hours: [28, 29, 30, 31],
    action: "PRICE",
    price: 600,
    scopeLabel: "2 PM-4 PM Price ₹600",
    originalRuleId: "abc123"  // Links to SlotRule DB
  }
]);
```
**What it stores:**
- Visual representation of SAVED rules
- Links to SlotRule documents via `originalRuleId`
- **Read-only display, actual data in SlotRule DB**

---

#### **D. Base Prices**
```typescript
const [todayBasePrice, setTodayBasePrice] = useState(''); // e.g., "500"
const [halfBasePrice, setHalfBasePrice] = useState('');   // e.g., "400" (football split)
const [fullBasePrice, setFullBasePrice] = useState('');   // e.g., "700" (football split)
```
**What it stores:**
- Default price for "Set Base" button
- **NOT saved anywhere! Pure UI state**
- When user clicks "Reset Today", these are lost

---

#### **E. Editor Inputs**
```typescript
const [todaySelected, setTodaySelected] = useState<number[]>([]); // Selected hour indices
const [todayEditorMode, setTodayEditorMode] = useState<'PRICE'|'CLOSE'|'OPEN'>('PRICE');
const [todayPriceInput, setTodayPriceInput] = useState(''); // Price input field
const [todayPriceHalfInput, setTodayPriceHalfInput] = useState(''); // Split mode
const [todayPriceFullInput, setTodayPriceFullInput] = useState(''); // Split mode
```
**What it stores:**
- Currently selected time slots
- Current mode (Price/Close/Open)
- Input field values
- **All temporary UI state**

---

### **CATEGORY 2: FOOTBALL SPLIT MODE** ❌ NOT IN DB

#### **Split Price Overrides**
```typescript
const [splitPriceOverrides, setSplitPriceOverrides] = useState<Record<number, {
  half?: number,
  full?: number
}>>({
  28: { half: 400, full: 700 },  // 2:00 PM
  29: { half: 450, full: 750 },  // 2:30 PM
  30: { half: 500, full: 800 }   // 3:00 PM
});
```
**What it stores:**
- Per-slot split prices (half court vs full court)
- **Optimistic UI - NOT in DB yet!**
- Should be synced to Slot documents when saved

---

### **CATEGORY 3: WEEK MODE STATE** ❌ NOT IN DB

```typescript
const [weekSlots, setWeekSlots] = useState<TodaySlot[]>([...48 segments]);
const [weekStaged, setWeekStaged] = useState<StagedToday[]>([]);
const [weekSelected, setWeekSelected] = useState<number[]>([]);
const [weekEditorMode, setWeekEditorMode] = useState<'PRICE'|'CLOSE'|'OPEN'>('PRICE');
const [weekPriceInput, setWeekPriceInput] = useState('');
const [weekBasePrice, setWeekBasePrice] = useState('');
```
**Same as Today mode, just for Week mode**

---

### **CATEGORY 4: CUSTOM MODE STATE** ❌ NOT IN DB

```typescript
const [customDays, setCustomDays] = useState<number[]>([1,2,3,4,5]); // Mon-Fri
const [customHours, setCustomHours] = useState<number[]>([]);
const [customAction, setCustomAction] = useState<'CLOSE'|'PRICE'|'OPEN'>();
const [customPrice, setCustomPrice] = useState('');
const [customStaged, setCustomStaged] = useState<CustomStagedRule[]>([
  {
    id: "custom_1",
    action: "PRICE",
    price: 600,
    date_start: "2026-01-01",
    date_end: "2026-12-31",
    days: [1, 2, 3, 4, 5],  // Mon-Fri
    hours: [28, 29, 30, 31],
    timeRanges: [{start: "14:00", end: "16:00"}]
  }
]);
```
**What it stores:**
- Multi-day rule builder state
- **Cleared after save → Becomes SlotRule in DB**

---

### **CATEGORY 5: UNIT SELECTION** ✅ Partially in DB

```typescript
const [layoutUnits, setLayoutUnits] = useState<any[]>([
  // Loaded FROM database (TurfUnit collection)
  { _id: "unit1", name: "Court 1", sportId: "sport_basket", kind: "UNIT" },
  { _id: "unit2", name: "Court 2", sportId: "sport_basket", kind: "UNIT" },
  { _id: "unit3", name: "Hole 1", sportId: "sport_golf", kind: "UNIT" }
]);

const [selectedUnitIds, setSelectedUnitIds] = useState<string[]>([
  "unit1", "unit2"  // Currently selected in UI
]);
```
**Status:**
- `layoutUnits` ✅ Loaded from DB (TurfUnit)
- `selectedUnitIds` ❌ Temporary UI state

---

### **CATEGORY 6: SPORT DISPLAY COUNTS** ❌ NOT IN DB

```typescript
const [sportDisplayCounts, setSportDisplayCounts] = useState<Record<string, number>>({
  football: 1,
  basketball: 2,  // Show 2 basketball courts
  golf: 3         // Show 3 golf holes
});
```
**What it stores:**
- How many units to display in UI
- **NOT in main DB!**
- Saved via: `POST /owner/layout/sport-counts` (separate storage)

---

### **CATEGORY 7: EXISTING RULES** ✅ FROM DB

```typescript
const [existingRules, setExistingRules] = useState<any[]>([
  // Loaded FROM database (SlotRule collection)
  {
    _id: "rule123",
    action: "PRICE",
    price: 600,
    date_start: "2026-01-27",
    date_end: "2026-01-27",
    days_of_week: 0b0000010,  // Tuesday only
    time_ranges: [{start: "14:00", end: "16:00"}],
    unit: "unit1",
    metadata: { sport: "basketball" }
  }
]);
```
**Status:** ✅ Loaded from SlotRule DB, used to rebuild UI

---

### **CATEGORY 8: CATEGORY PRICING** ❌ AsyncStorage Only

```typescript
const [categoryPricing, setCategoryPricing] = useState<any>({
  offpeak: { basePrice: "600", discounts: { "1.0": "0" }, finalPrices: { "1.0": 600 } },
  morning: { basePrice: "800", discounts: { "1.0": "0" }, finalPrices: { "1.0": 800 } },
  afternoon: { basePrice: "1000", discounts: { "1.0": "0" }, finalPrices: { "1.0": 1000 } },
  evening: { basePrice: "1200", discounts: { "1.0": "0" }, finalPrices: { "1.0": 1200 } }
});
```
**Status:** ❌ Stored in AsyncStorage, NOT in DB

---

## 🎯 THE CORE PROBLEM

### **What Happens Now:**

```
┌─────────────────────────────────────────────────────────────┐
│ TODAY MODE - User sets 2 PM-6 PM = ₹600                    │
└─────────────────────────────────────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────────┐
│ stagedToday = [{ hours: [28-35], price: 600 }]             │
│ ❌ FRONTEND STATE ONLY                                      │
└─────────────────────────────────────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────────┐
│ User clicks "Save"                                          │
└─────────────────────────────────────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────────┐
│ Creates SlotRule in DB:                                     │
│ { action: "PRICE", price: 600, time_ranges: [...] }        │
│ ✅ SAVED TO DATABASE                                        │
└─────────────────────────────────────────────────────────────┘
                           ↓
┌─────────────────────────────────────────────────────────────┐
│ BUT: Existing Slot documents NOT updated! ❌                │
│                                                             │
│ Slot {                                                      │
│   startTime: "2:00 PM",                                     │
│   price: 500  ← OLD PRICE STILL HERE!                      │
│ }                                                           │
└─────────────────────────────────────────────────────────────┘
```

---

## 🔥 CRITICAL ISSUES

### **Issue 1: Price Changes Don't Sync**
- Change price in Today mode: ₹600 → ₹800
- SlotRule updated ✅
- Slot documents still have ₹600 ❌

### **Issue 2: Reset Today Doesn't Clean Slots**
- Delete all rules for today
- SlotRule deleted ✅
- Slot documents still exist with old prices ❌

### **Issue 3: Football Split Prices Not Saved**
- Set Half Court = ₹400, Full Court = ₹700
- Stored in `splitPriceOverrides` state ❌
- NOT in SlotRule or Slot DB ❌

### **Issue 4: Base Prices Lost**
- Set base price ₹500
- Stored in `todayBasePrice` state ❌
- NOT saved anywhere ❌
- Lost when screen unmounts ❌

---

## ✅ WHAT'S ALREADY IN DATABASE

### **1. TurfUnit Collection**
- Court 1, Court 2, Hole 1, Hole 2
- Created via "Manage Sports"
- ✅ PERMANENT STORAGE

### **2. SlotRule Collection**
- Price overrides, close rules
- Created when you click "Save" in Today/Week/Custom
- ✅ PERMANENT STORAGE
- ❌ BUT: Doesn't update Slot documents!

### **3. Sport Collection**
- Basketball, Golf, etc.
- Created in Manage Sports screen
- ✅ PERMANENT STORAGE

### **4. Slot Collection** (THE PROBLEM!)
- Actual bookable slots
- Created when you click "Generate Slots"
- ✅ PERMANENT STORAGE
- ❌ BUT: Never updated when rules change!

---

## 🎯 WHAT NEEDS TO BE FIXED

### **Priority 1: Sync SlotRule → Slot**
When SlotRule changes, update matching Slot documents:
- Price changes
- Close/Open status
- Time range modifications

### **Priority 2: Protect Booked Slots**
Don't update Slots with status:
- `reserved` (user is paying)
- `booked` (paid)

### **Priority 3: Reset Today Should Clean Slots**
When deleting SlotRule for today:
- Also reset/delete matching Slot documents
- Or set them back to base prices

### **Priority 4: Save Football Split Prices**
- Store half/full prices in Slot documents
- Link to SlotRule metadata

### **Priority 5: Base Price Persistence**
- Option A: Save to TurfUnit as `defaultPrice`
- Option B: Create a "base rule" in SlotRule
- Option C: Store in owner/turf settings

---

## 📊 SUMMARY TABLE

| **Item** | **Current State** | **Should Be** |
|----------|-------------------|---------------|
| **todaySlots** | ❌ Frontend only | ✅ Sync to Slot DB |
| **stagedToday** | ❌ Frontend only | ✅ Convert to SlotRule → Sync to Slot |
| **appliedToday** | ✅ From SlotRule DB | ✅ Keep as is (visual) |
| **Base Prices** | ❌ Frontend only | ✅ Save to TurfUnit or Settings |
| **splitPriceOverrides** | ❌ Frontend only | ✅ Save to Slot documents |
| **existingRules** | ✅ From SlotRule DB | ✅ Keep as is |
| **layoutUnits** | ✅ From TurfUnit DB | ✅ Keep as is |
| **selectedUnitIds** | ❌ Frontend only | ✅ Keep as is (UI state) |
| **Slot documents** | ✅ In DB | ❌ NOT synced with SlotRule! |

---

## 🚀 NEXT STEPS

1. **Add sync endpoint** to update Slot documents when SlotRule changes
2. **Integrate sync** into saveTodayChanges, saveWeekChanges, saveCustom
3. **Add reset cleanup** to deleteAllTodayRules
4. **Handle football split** prices properly
5. **Add base price** persistence

Would you like me to proceed with implementation?
