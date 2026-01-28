# 🔍 DEEP CODE ANALYSIS - Today Mode Sync Implementation Plan

## Date: January 28, 2026

---

## ✅ **COMPLETE UNDERSTANDING ACHIEVED**

After thorough analysis of the codebase, here's my complete understanding and exact implementation plan.

---

## 📊 **CURRENT STATE - How Everything Works**

### **1. Base Price Flow** ✅ UNDERSTOOD

**Frontend:** CreateSlotsScreen.tsx
```typescript
// Lines 93-96: State declarations
const [todayBasePrice, setTodayBasePrice] = useState('');
const [halfBasePrice, setHalfBasePrice] = useState(''); 
const [fullBasePrice, setFullBasePrice] = useState('');

// Line 1854-1864: Set Base Price function
const quickSetBasePrice = () => {
  if(!todayBasePrice.trim()) return;
  
  // Get all open slots (not closed)
  const openSegs = todaySlots.filter(s => s.status !== 'closed').map(s => s.idx);
  
  // Add to staged (temporary state)
  setStagedToday(p => [...p, {
    id: 'td-' + (p.length + 1),
    hours: openSegs,
    action: 'PRICE',
    price: parseFloat(todayBasePrice),
    scopeLabel: `All Open Segments Price ₹${todayBasePrice}`
  }]);
  
  setTodayBasePrice(''); // Clear input
};
```

**Storage:** ❌ NOT in DB - Only in React state (`stagedToday`)  
**When Saved:** Becomes SlotRule document (NOT Slot document!)

---

### **2. Split Pricing (Football Half/Full)** ✅ UNDERSTOOD

**Frontend:** CreateSlotsScreen.tsx
```typescript
// Line 718-741: Football split mode
const footballSplitActive = useMemo(() => {
  const halfA = layoutUnits.find(u => u.code === 'HALF_A' && u.active !== false);
  const halfB = layoutUnits.find(u => u.code === 'HALF_B' && u.active !== false);
  const full = layoutUnits.find(u => u.code === 'FULL' && u.active !== false && u.kind === 'BUNDLE');
  return !!(halfA && halfB && full);
}, [layoutUnits]);

// Line 727-740: Toggle function
const toggleFootballSplit = async () => {
  const endpoint = footballSplitActive ? 'merge' : 'split';
  await SlotsService.layoutFootball(endpoint);
  // Creates HALF_A, HALF_B, FULL units in TurfUnit DB
};
```

**UI Display:** Lines 3665-3666
```typescript
<TouchableOpacity onPress={toggleFootballSplit}>
  <Text>{footballSplitActive ? 'Remove 2nd Turf' : 'Add 2nd Turf'}</Text>
</TouchableOpacity>
```

**Storage:**
- ✅ Units (HALF_A, HALF_B, FULL) → TurfUnit DB
- ❌ Split prices (₹300 half, ₹600 full) → Only in `stagedToday` state
- ❌ NOT synced to Slot documents!

---

### **3. Category Pricing** ✅ UNDERSTOOD

**Frontend:** CreateSlotsScreen.tsx Lines 1867-1927
```typescript
const applyCategoryPricing = (category: 'offpeak' | 'morning' | 'afternoon' | 'evening') => {
  const categoryData = categoryPricing[category];
  
  // Define time ranges (half-hour indices)
  let hours: number[] = [];
  
  switch (category) {
    case 'offpeak':  // 1 AM - 6 AM = indices 2-11
      hours = Array.from({length: 10}, (_, i) => 2 + i);
      break;
    case 'morning':  // 6 AM - 12 PM = indices 12-23
      hours = Array.from({length: 12}, (_, i) => 12 + i);
      break;
    case 'afternoon': // 12 PM - 6 PM = indices 24-35
      hours = Array.from({length: 12}, (_, i) => 24 + i);
      break;
    case 'evening':   // 6 PM - 12 AM = indices 36-47
      hours = Array.from({length: 12}, (_, i) => 36 + i);
      break;
  }
  
  // Filter only open slots
  const openHours = hours.filter(h => {
    const slot = todaySlots.find(s => s.idx === h);
    return slot && slot.status !== 'closed';
  });
  
  // Add to staged
  setStagedToday(p => [...p, {
    id: 'td-' + (p.length + 1),
    hours: openHours,
    action: 'PRICE',
    price: categoryData.finalPrice,
    scopeLabel: `${label} Price ₹${categoryData.finalPrice}`
  }]);
};
```

**Storage:**
- ✅ Category pricing loaded from AsyncStorage (line 118-120)
- ❌ Applied categories → Only in `stagedToday` state
- ❌ NOT synced to Slot documents!

---

### **4. Auto-Reset on Date Change** ✅ UNDERSTOOD

**Backend:** slotController.js Lines 431-514
```javascript
exports.checkTodayRulesCleanup = async (req, res) => {
  const todayISO = new Date().toISOString().slice(0, 10);
  
  // Find rules for today
  const todayRules = await SlotRule.find({
    owner: ownerModel._id,
    date_start: { $lte: todayDate },
    date_end: { $gte: todayDate }
  });
  
  // Find OLD today rules (yesterday or earlier)
  const oldTodayRules = todayRules.filter(r => {
    const start = new Date(r.date_start).toISOString().slice(0, 10);
    const end = new Date(r.date_end).toISOString().slice(0, 10);
    return start === end && start < todayISO; // Yesterday
  });
  
  if (oldTodayRules.length > 0) {
    // Archive to TodaySlotHistory
    await TodaySlotHistory.insertMany(historyEntries);
    
    // Delete old rules
    await SlotRule.deleteMany({ _id: { $in: oldIds } });
  }
  
  res.json({ archivedCount: oldTodayRules.length });
};
```

**Frontend:** CreateSlotsScreen.tsx Lines 297-308
```typescript
if (mode === 'today') {
  const cleanupRes = await SlotsService.checkTodayCleanup();
  if (cleanupRes.data?.archivedCount > 0) {
    toast.show(`Archived ${cleanupRes.data.archivedCount} old rules`, { kind: 'info' });
  }
}
```

**What Happens:**
1. ✅ Old SlotRule documents archived to TodaySlotHistory
2. ✅ Old SlotRule documents deleted
3. ❌ **Old Slot documents NOT touched!** ← PROBLEM

---

### **5. Sport-Specific Reset Today** ✅ UNDERSTOOD

**Frontend:** CreateSlotsScreen.tsx Lines 1958-2033
```typescript
const deleteAllTodayRules = async () => {
  const bitMask = (1 << (todayDowIndex - 1));
  
  // Filter rules for today
  const rulesToDelete = existingRules.filter(r => {
    // Date check
    if (new Date(r.date_start) > new Date(todayISO)) return false;
    if (new Date(r.date_end) < new Date(todayISO)) return false;
    
    // Day of week check
    if ((r.days_of_week & bitMask) === 0) return false;
    
    // Exclusions check
    if (r.exclusions?.some(ex => new Date(ex).toISOString().slice(0, 10) === todayISO)) return false;
    
    // SPORT FILTERING
    if (layoutEnabled) {
      const currentSportType = selectedSports.length === 1 ? selectedSports[0] : null;
      if (currentSportType) {
        const rSport = r.sportType || 
          (r.unit ? layoutUnits.find(u => u._id === r.unit)?.metadata?.sport : null) || 
          null;
        if (rSport !== currentSportType) return false;
      }
    }
    
    return true;
  });
  
  // Delete rules
  await Promise.all(rulesToDelete.map(r => SlotsService.deleteRule(r._id)));
  
  // Refresh UI
  const res = await SlotsService.listRules();
  setExistingRules(res.data.rules);
  rebuildAppliedToday();
  setAppliedToday([]);
  setStagedToday([]);
};
```

**What Happens:**
1. ✅ Filters rules by sport (basketball/golf/turf)
2. ✅ Deletes only selected sport's rules
3. ❌ **Slot documents NOT deleted!** ← PROBLEM

---

### **6. Save Today Changes** ✅ UNDERSTOOD

**Frontend:** CreateSlotsScreen.tsx Lines 2038-2245
```typescript
const saveTodayChanges = async () => {
  // Build sport-filtered unit IDs
  let localSportFilteredUnitIds = selectedUnitIds;
  if (layoutEnabled && selectedUnitIds.length && selectedSports.length > 0) {
    localSportFilteredUnitIds = selectedUnitIds.filter(unitId => {
      const unit = layoutUnits.find(u => u._id === unitId);
      const unitSport = (unit.sportId?.name || unit.metadata?.sport || 'football').toLowerCase();
      return selectedSports.includes(unitSport);
    });
  }
  
  // Delete conflicting rules
  await Promise.all(Array.from(deleteIds).map(id => SlotsService.deleteRule(id)));
  
  // Build final rules
  const baseRules = [];
  stagedToday.forEach(st => {
    if (st.action !== 'PRICE') return;
    const ranges = buildTodayRanges(st.hours);
    baseRules.push({
      action: 'PRICE',
      price: st.price,
      date_start: todayISO,
      date_end: todayISO,
      days_of_week: bitMask,
      time_ranges: ranges,
      exclusions: []
    });
  });
  
  // Duplicate for each unit
  let finalRules = baseRules;
  if (layoutEnabled && localSportFilteredUnitIds.length) {
    if (localSportFilteredUnitIds.length === 1) {
      finalRules = baseRules.map(r => ({
        ...r,
        unit: localSportFilteredUnitIds[0],
        metadata: { sport: sportFromUnit }
      }));
    } else {
      finalRules = [];
      localSportFilteredUnitIds.forEach(uid => {
        baseRules.forEach(r => finalRules.push({
          ...r,
          unit: uid,
          metadata: { sport: sportFromUnit }
        }));
      });
    }
  }
  
  // Save to SlotRule DB
  if (finalRules.length) {
    await SlotsService.createRules(finalRules);
  }
  
  // ❌ NO SYNC TO SLOT DOCUMENTS!
};
```

**What Happens:**
1. ✅ Creates SlotRule documents (1 per unit)
2. ✅ Adds metadata.sport for filtering
3. ❌ **Slot documents NOT updated!** ← PROBLEM

---

## 🎯 **THE EXACT SYNC POINTS NEEDED**

### **SYNC POINT 1: After Save (Line ~2238)**

**Current code:**
```typescript
if (finalRules.length) {
  await SlotsService.createRules(finalRules);
}
const res = await SlotsService.listRules();
// ← INSERT SYNC HERE
```

**What to add:**
```typescript
// Sync Slot documents to match SlotRule changes
if (finalRules.length) {
  await SlotsService.syncSlotsFromRules({
    date: todayISO,
    unitIds: localSportFilteredUnitIds,
    rules: finalRules
  });
}
```

---

### **SYNC POINT 2: After Reset Today (Line ~2028)**

**Current code:**
```typescript
await Promise.all(rulesToDelete.map(r => SlotsService.deleteRule(r._id)));
const res = await SlotsService.listRules();
setExistingRules(res.data.rules);
// ← INSERT SYNC HERE
```

**What to add:**
```typescript
// Reset Slot documents for deleted rules
await SlotsService.resetSlotsForDate({
  date: todayISO,
  unitIds: rulesToDelete.map(r => r.unit).filter(Boolean)
});
```

---

### **SYNC POINT 3: Auto-Reset Cleanup (Backend slotController.js Line ~500)**

**Current code:**
```javascript
// Delete old rules
await SlotRule.deleteMany({ _id: { $in: oldIds } });
console.log(`✅ Deleted ${oldIds.length} old today rules`);
// ← INSERT SYNC HERE

res.json({ archivedCount: oldTodayRules.length });
```

**What to add:**
```javascript
// Delete matching Slot documents
await Slot.deleteMany({
  owner: ownerModel._id,
  date: { $in: uniqueDates },
  status: { $in: ['available', 'closed'] } // Don't touch booked/reserved
});
```

---

## 🛠️ **IMPLEMENTATION STEPS**

### **Step 1: Backend - Add Sync Endpoint**

**File:** `backend/controllers/slotController.js`  
**Location:** After line 701 (end of file)

```javascript
// Sync Slot documents when SlotRule changes (Today mode)
exports.syncSlotsFromRules = async (req, res) => {
  try {
    const ownerJwt = req.user;
    if (ownerJwt?.role !== 'owner') return res.status(403).json({ error: 'Owner role required' });
    
    const ownerModel = await Owner.findOne({ ownerId: ownerJwt.ownerId });
    if (!ownerModel) return res.status(404).json({ error: 'Owner not found' });

    const { date, unitIds, rules } = req.body;
    if (!date) return res.status(400).json({ error: 'date required' });

    const dateObj = new Date(date);
    const dateStart = startOfDay(dateObj);
    const dateEnd = new Date(dateStart);
    dateEnd.setDate(dateEnd.getDate() + 1);

    let updateCount = 0;

    // Process each rule
    for (const rule of rules) {
      const { action, price, time_ranges, unit } = rule;

      // Build time slot query
      const startTimes = [];
      if (time_ranges && time_ranges.length) {
        time_ranges.forEach(tr => {
          const [sh, sm] = tr.start.split(':').map(Number);
          const [eh, em] = tr.end.split(':').map(Number);
          
          // Generate all half-hour slots in range
          for (let h = sh; h < eh || (h === eh && em > 0); h++) {
            const baseDate = new Date(dateStart);
            baseDate.setHours(h, 0, 0, 0);
            startTimes.push(baseDate);
            
            if (h < eh || em >= 30) {
              const halfDate = new Date(dateStart);
              halfDate.setHours(h, 30, 0, 0);
              startTimes.push(halfDate);
            }
          }
        });
      }

      // Build query
      const query = {
        owner: ownerModel._id,
        startTime: { $gte: dateStart, $lt: dateEnd },
        status: { $in: ['available', 'closed'] } // Protect booked/reserved
      };

      if (unit) query.unit = unit;
      if (startTimes.length) query.startTime = { $in: startTimes };

      // Update based on action
      let updateData = {};
      if (action === 'CLOSE') {
        updateData = { status: 'closed', price: 0 };
      } else if (action === 'PRICE') {
        updateData = { status: 'available', price };
      }

      const result = await Slot.updateMany(query, { $set: updateData });
      updateCount += result.modifiedCount;
    }

    res.json({ success: true, updated: updateCount });
  } catch (e) {
    console.error('syncSlotsFromRules error', e);
    res.status(500).json({ error: e.message });
  }
};

// Reset Slot documents when rules deleted (Today mode)
exports.resetSlotsForDate = async (req, res) => {
  try {
    const ownerJwt = req.user;
    if (ownerJwt?.role !== 'owner') return res.status(403).json({ error: 'Owner role required' });
    
    const ownerModel = await Owner.findOne({ ownerId: ownerJwt.ownerId });
    if (!ownerModel) return res.status(404).json({ error: 'Owner not found' });

    const { date, unitIds } = req.body;
    if (!date) return res.status(400).json({ error: 'date required' });

    const dateObj = new Date(date);
    const dateStart = startOfDay(dateObj);
    const dateEnd = new Date(dateStart);
    dateEnd.setDate(dateEnd.getDate() + 1);

    const query = {
      owner: ownerModel._id,
      startTime: { $gte: dateStart, $lt: dateEnd },
      status: { $in: ['available', 'closed'] } // Protect booked/reserved
    };

    if (unitIds && unitIds.length) {
      query.unit = { $in: unitIds };
    }

    // Option A: Delete slots
    const result = await Slot.deleteMany(query);
    
    // Option B: Reset to base status
    // const result = await Slot.updateMany(query, { $set: { status: 'available', price: 0 } });

    res.json({ success: true, deleted: result.deletedCount });
  } catch (e) {
    console.error('resetSlotsForDate error', e);
    res.status(500).json({ error: e.message });
  }
};
```

---

### **Step 2: Backend - Add Routes**

**File:** `backend/routes/owner.js`  
**Location:** After line 81 (after existing slot routes)

```javascript
// Sync endpoints for Today mode
router.post('/slots/sync-from-rules', authenticate, slotController.syncSlotsFromRules);
router.post('/slots/reset-for-date', authenticate, slotController.resetSlotsForDate);
```

---

### **Step 3: Frontend - Add Service Methods**

**File:** `frontend/services/slots.ts`  
**Location:** After line 18 (after createRules)

```typescript
syncSlotsFromRules: (data: { date: string; unitIds: string[]; rules: any[] }) => 
  api.post('/owner/slots/sync-from-rules', data),
resetSlotsForDate: (data: { date: string; unitIds: string[] }) => 
  api.post('/owner/slots/reset-for-date', data),
```

---

### **Step 4: Frontend - Integrate into Save**

**File:** `frontend/screens/CreateSlotsScreen.tsx`  
**Location:** Line ~2238 (after `await SlotsService.createRules(finalRules)`)

```typescript
if (finalRules.length) {
  await SlotsService.createRules(finalRules as any);
  
  // ✅ NEW: Sync Slot documents
  try {
    await SlotsService.syncSlotsFromRules({
      date: todayISO,
      unitIds: localSportFilteredUnitIds,
      rules: finalRules
    });
    console.log('✅ Synced Slot documents');
  } catch (syncErr) {
    console.error('Slot sync failed:', syncErr);
    // Don't fail the save, just log
  }
}
```

---

### **Step 5: Frontend - Integrate into Reset Today**

**File:** `frontend/screens/CreateSlotsScreen.tsx`  
**Location:** Line ~2025 (after `await Promise.all(rulesToDelete.map(...))`)

```typescript
if (confirmed) {
  await Promise.all(rulesToDelete.map(r => SlotsService.deleteRule(r._id).catch(() => null)));
  
  // ✅ NEW: Reset Slot documents
  try {
    const unitIdsToReset = [...new Set(rulesToDelete.map(r => r.unit).filter(Boolean))];
    if (unitIdsToReset.length > 0) {
      await SlotsService.resetSlotsForDate({
        date: todayISO,
        unitIds: unitIdsToReset
      });
      console.log('✅ Reset Slot documents');
    }
  } catch (resetErr) {
    console.error('Slot reset failed:', resetErr);
  }
  
  const res = await SlotsService.listRules();
  // ... rest of code
}
```

---

### **Step 6: Backend - Auto-Cleanup Sync**

**File:** `backend/controllers/slotController.js`  
**Location:** Line ~500 (after `await SlotRule.deleteMany(...)`)

```javascript
// Delete old rules
await SlotRule.deleteMany({ _id: { $in: oldIds } });
console.log(`✅ Deleted ${oldIds.length} old today rules`);

// ✅ NEW: Delete matching Slot documents
const uniqueDates = [...new Set(oldTodayRules.map(r => 
  new Date(r.date_start).toISOString().slice(0, 10)
))];
const dateObjects = uniqueDates.map(d => startOfDay(new Date(d)));

const slotDeleteResult = await Slot.deleteMany({
  owner: ownerModel._id,
  date: { $in: dateObjects },
  status: { $in: ['available', 'closed'] }
});
console.log(`✅ Deleted ${slotDeleteResult.deletedCount} old Slot documents`);
```

---

## ⚠️ **CRITICAL SAFEGUARDS**

### **1. Never Touch Booked Slots**
```javascript
status: { $in: ['available', 'closed'] } // Always exclude 'booked', 'reserved'
```

### **2. Sport-Specific Filtering**
```javascript
// Only update slots for selected units
if (unit) query.unit = unit;
if (unitIds && unitIds.length) query.unit = { $in: unitIds };
```

### **3. Date-Specific Filtering**
```javascript
// Only affect slots for exact date
startTime: { $gte: dateStart, $lt: dateEnd }
```

---

## ✅ **WHAT WON'T CHANGE**

1. ✅ Existing SlotRule creation logic
2. ✅ Existing UI components (TodaySlotsPanel, etc.)
3. ✅ Existing state management
4. ✅ Week mode and Custom mode (not touching them)
5. ✅ Sport management flow
6. ✅ Unit creation flow
7. ✅ Frontend visual timeline
8. ✅ Booking protection logic

---

## 📋 **TESTING CHECKLIST**

After implementation, test:
1. ✅ Set base price → Save → Check Slot DB has correct prices
2. ✅ Apply category pricing → Save → Check Slot DB updated
3. ✅ Close slots → Save → Check Slot DB status=closed
4. ✅ Reset Today → Check Slot DB slots deleted/reset
5. ✅ Auto-reset (next day) → Check old Slot docs cleaned
6. ✅ Split pricing → Check half/full prices in Slot DB
7. ✅ Sport isolation → Basketball rules don't affect Golf slots
8. ✅ Booked slots protected → Don't change booked status
9. ✅ Multiple units → Each unit's slots updated independently

---

## 🚀 **READY TO PROCEED?**

This plan:
- ✅ Doesn't change existing functionality
- ✅ Only adds sync logic at 3 specific points
- ✅ Protects booked slots
- ✅ Maintains sport isolation
- ✅ Preserves all current features

**Shall I implement this? Type "IMPLEMENT" to proceed.**
