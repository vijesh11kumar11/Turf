# 🔍 SAVE FLOW ANALYSIS - What Gets Saved Where?

## Date: January 27, 2026

---

## 📱 YOUR EXACT FLOW: Click Slots → Close → Stage → Save

### **Step 1: Click Some Slots** ✅ Frontend State Only
```typescript
// Location: CreateSlotsScreen.tsx
const [todaySelected, setTodaySelected] = useState<number[]>([]);
```

**What happens:**
- You tap slots like 2 PM (index 28), 2:30 PM (index 29), 3 PM (index 30)
- Stored in: `todaySelected = [28, 29, 30]`
- **❌ NOT in database yet**
- **✅ Just UI highlighting**

---

### **Step 2: Click "Close"** ✅ Frontend State Only
```typescript
// Location: CreateSlotsScreen.tsx
const [todayEditorMode, setTodayEditorMode] = useState<'PRICE'|'CLOSE'|'OPEN'>('PRICE');
```

**What happens:**
- Changes mode from PRICE → CLOSE
- Stored in: `todayEditorMode = 'CLOSE'`
- **❌ NOT in database yet**
- **✅ Just UI mode toggle**

---

### **Step 3: Click "Stage"** ✅ Frontend State Only
```typescript
// Location: CreateSlotsScreen.tsx (inside TodaySlotsPanel component)
const [stagedToday, setStagedToday] = useState<StagedToday[]>([]);
```

**What happens:**
```typescript
// Adds to stagedToday array
setStagedToday(prev => [...prev, {
  id: "temp_12345",
  hours: [28, 29, 30],  // The selected slots
  action: "CLOSE",       // The mode you chose
  scopeLabel: "2 PM-3:30 PM Closed"
}]);
```

**Visual timeline updates:**
```typescript
// Also updates todaySlots for visual display
setTodaySlots(prev => prev.map(slot => {
  if ([28, 29, 30].includes(slot.idx)) {
    return { ...slot, status: 'closed', pending: true };
  }
  return slot;
}));
```

**Status:**
- **❌ NOT in database yet!**
- **✅ Stored in React state: `stagedToday`**
- **✅ Visual: Red bars appear on timeline**

---

### **Step 4: Click "Save"** ✅ NOW Saves to Database!

#### **4A. Frontend calls API** 
```typescript
// Location: CreateSlotsScreen.tsx lines 2038-2350

const saveTodayChanges = async () => {
  // Build rules from stagedToday
  const finalRules = [];
  
  // Process CLOSE rules
  stagedToday.forEach(st => {
    if (st.action !== 'CLOSE') return;
    
    const ranges = buildTodayRanges(st.hours);
    // Converts hours [28, 29, 30] → [{start: "14:00", end: "15:30"}]
    
    finalRules.push({
      action: 'CLOSE',
      date_start: todayISO,  // "2026-01-27"
      date_end: todayISO,    // "2026-01-27"
      days_of_week: (1 << (todayDowIndex - 1)),  // e.g., 0b0000010 for Tuesday
      time_ranges: ranges,
      exclusions: [],
      unit: "unit123",  // If you selected a specific court
      metadata: { sport: "basketball" }
    });
  });
  
  // 🚀 SAVES TO DATABASE
  await SlotsService.createRules(finalRules);
};
```

#### **4B. Frontend Service sends to Backend**
```typescript
// Location: frontend/services/slots.ts line 18

createRules: (rules: SlotRule[]) => 
  api.post('/owner/slot-rules', { rules })
```

**HTTP Request:**
```
POST http://localhost:5000/owner/slot-rules
Headers: { Authorization: "Bearer YOUR_JWT_TOKEN" }
Body: {
  "rules": [
    {
      "action": "CLOSE",
      "date_start": "2026-01-27",
      "date_end": "2026-01-27",
      "days_of_week": 2,  // Tuesday bit
      "time_ranges": [{"start": "14:00", "end": "15:30"}],
      "exclusions": [],
      "unit": "unit123",
      "metadata": {"sport": "basketball"}
    }
  ]
}
```

#### **4C. Backend receives and saves**
```javascript
// Location: backend/routes/owner.js line 79
router.post('/slot-rules', authenticate, slotController.createRules);

// Location: backend/controllers/slotController.js line 320-345
exports.createRules = async (req, res) => {
  const ownerModel = await Owner.findOne({ ownerId: ownerJwt.ownerId });
  
  const docs = [];
  for (const r of rules) {
    const doc = new SlotRule({
      owner: ownerModel._id,
      turf: ownerModel.turf || null,
      unit: r.unit || null,
      metadata: r.metadata || {},
      action: r.action,           // "CLOSE"
      price: r.price,             // undefined for CLOSE
      date_start: new Date(r.date_start),  // 2026-01-27
      date_end: new Date(r.date_end),      // 2026-01-27
      days_of_week: r.days_of_week,  // 2
      time_ranges: r.time_ranges,    // [{start: "14:00", end: "15:30"}]
      exclusions: r.exclusions,
      priority: 10,
      status: 'ACTIVE'
    });
    docs.push(doc);
  }
  
  // ✅ SAVES TO SlotRule COLLECTION
  await SlotRule.insertMany(docs);
  
  res.json({ success: true, created: docs.length });
};
```

---

## 🎯 ANSWER TO YOUR QUESTION

### **Where does it save?**

✅ **Saves to `SlotRule` collection (MongoDB)**

**NOT** to `Slot` collection!

---

## 🔴 THE PROBLEM

### **What happens with existing Slot documents?**

```
┌───────────────────────────────────────────────────────────┐
│ BEFORE SAVE                                               │
├───────────────────────────────────────────────────────────┤
│                                                           │
│ Slot Collection (actual bookable slots):                 │
│   { startTime: "2:00 PM", price: 600, status: "open" }   │
│   { startTime: "2:30 PM", price: 600, status: "open" }   │
│   { startTime: "3:00 PM", price: 600, status: "open" }   │
│                                                           │
│ SlotRule Collection (empty):                             │
│   (no rules yet)                                         │
└───────────────────────────────────────────────────────────┘

You click slots 2-3:30 PM → Close → Stage → Save

┌───────────────────────────────────────────────────────────┐
│ AFTER SAVE                                                │
├───────────────────────────────────────────────────────────┤
│                                                           │
│ Slot Collection (NOT UPDATED! ❌):                        │
│   { startTime: "2:00 PM", price: 600, status: "open" }   │
│   { startTime: "2:30 PM", price: 600, status: "open" }   │
│   { startTime: "3:00 PM", price: 600, status: "open" }   │
│   ☠️ STILL SHOWS OPEN! Users can still book!              │
│                                                           │
│ SlotRule Collection (NEW RULE ADDED ✅):                  │
│   {                                                       │
│     action: "CLOSE",                                      │
│     date_start: "2026-01-27",                            │
│     date_end: "2026-01-27",                              │
│     time_ranges: [{start: "14:00", end: "15:30"}]        │
│   }                                                       │
└───────────────────────────────────────────────────────────┘
```

---

## 💥 IMPACT ON USERS

### **What users see:**

```javascript
// User opens booking screen
GET /owner/slots/public?date=2026-01-27

// Backend returns slots from Slot collection
[
  { _id: "slot1", startTime: "2:00 PM", status: "open", price: 600 },  // ❌ WRONG!
  { _id: "slot2", startTime: "2:30 PM", status: "open", price: 600 },  // ❌ WRONG!
  { _id: "slot3", startTime: "3:00 PM", status: "open", price: 600 }   // ❌ WRONG!
]

// User can book these slots even though you marked them CLOSED!
```

**Rules are NOT applied when fetching public slots!**

---

## 🔍 WHERE RULES ARE ACTUALLY USED

### **Currently used ONLY for:**

1. **Visual display in Create Slots screen**
   - Frontend calls `GET /owner/slot-rules`
   - Rebuilds timeline visualization
   - Shows red/orange/green bars

2. **Manual evaluation endpoint** (not used in booking flow)
   ```javascript
   GET /owner/slot-rules/evaluate?date=2026-01-27&time=14:00
   // Returns: { action: "CLOSE" }
   ```

3. **New slot generation**
   - When you click "Generate Slots" button
   - Backend applies rules to NEW slots only
   - Doesn't update existing slots

---

## ✅ WHAT SHOULD HAPPEN

### **Option 1: Update Slot documents when saving rules** (RECOMMENDED)

```javascript
// After saving SlotRule, also update matching Slots

exports.createRules = async (req, res) => {
  // Save to SlotRule
  await SlotRule.insertMany(docs);
  
  // ✅ ALSO UPDATE SLOT DOCUMENTS
  for (const rule of docs) {
    if (rule.action === 'CLOSE') {
      await Slot.updateMany(
        {
          owner: ownerModel._id,
          date: { $gte: rule.date_start, $lte: rule.date_end },
          // Match time ranges
          startTime: { $in: getTimesFromRanges(rule.time_ranges) },
          status: { $nin: ['booked', 'reserved'] }  // Don't close booked slots!
        },
        {
          $set: { 
            status: 'closed',
            price: null  // Clear price
          }
        }
      );
    }
  }
};
```

### **Option 2: Apply rules when fetching slots** (SLOWER)

```javascript
exports.listPublicSlots = async (req, res) => {
  // Get all slots
  const slots = await Slot.find({ date, turf });
  
  // Fetch all rules
  const rules = await SlotRule.find({ date_start: { $lte: date }, date_end: { $gte: date } });
  
  // Apply rules to each slot
  const enrichedSlots = slots.map(slot => {
    const matchingRule = findMatchingRule(slot, rules);
    if (matchingRule?.action === 'CLOSE') {
      slot.status = 'closed';
    }
    return slot;
  });
  
  res.json({ slots: enrichedSlots });
};
```

---

## 📊 SUMMARY TABLE

| **Action** | **Saves to SlotRule?** | **Updates Slot?** | **Impact** |
|------------|----------------------|------------------|-----------|
| Click slots | ❌ No | ❌ No | Just UI selection |
| Click "Close" | ❌ No | ❌ No | Just mode change |
| Click "Stage" | ❌ No | ❌ No | React state only |
| Click "Save" | ✅ **YES** | ❌ **NO** | **Rules saved but slots not updated!** |

---

## 🚨 CRITICAL BUG

**When you save CLOSE rules:**
- ✅ SlotRule document created
- ❌ Slot documents NOT updated
- ❌ Users can still book "closed" slots
- ❌ Frontend shows closed (because it reads rules)
- ❌ Backend booking allows bookings (because it reads slots)

**This is the synchronization issue from [FRONTEND_STATE_ANALYSIS.md](FRONTEND_STATE_ANALYSIS.md)!**

---

## 🎯 NEXT STEPS

Would you like me to implement the sync solution to update Slot documents when you save CLOSE/PRICE rules?

This will ensure:
- Save CLOSE → Slot documents marked as closed
- Save PRICE → Slot documents updated with new price
- Reset Today → Slot documents reset to open/base price
