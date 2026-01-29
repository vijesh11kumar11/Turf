# TEST PLAN: Sync Verification

## Date: January 29, 2026
## Purpose: Verify SlotRules and Slot documents sync after "Save and Apply Changes"

---

## 📋 STEPS TO FOLLOW

### Step 1: Reset Today
1. Open CreateSlots screen (Today mode)
2. Click "Reset Today" button
3. **Capture frontend console output** (look for 🗑️ RESET TODAY logs)
4. **Capture backend console output** (look for reset API logs)

### Step 2: Generate Slots (CRITICAL - Don't Skip!)
1. Click "Generate Slots" button
2. **Capture frontend console output** (look for 🎯 GENERATE SLOTS logs)
3. **Capture backend console output** (look for generation stats)
4. **Note the response**: How many slots created?

### Step 3: Set Price
1. Select time range (e.g., evening 18:00-24:00)
2. Set price (e.g., ₹4444)
3. Set category if available
4. **DO NOT click Save yet**
5. **Capture frontend console** (should show staged rule)

### Step 4: Save & Apply Changes
1. Click "Save & Apply Changes" button
2. **Capture FULL frontend console output** starting from:
   ```
   💾 ========== SAVE & APPLY CHANGES STARTED ==========
   ```
3. **Capture FULL backend console output** especially:
   ```
   🔵 ========== SYNC SLOTS FROM RULES STARTED ==========
   ```

---

## 🔍 WHAT TO LOOK FOR IN LOGS

### Frontend Console (Important Lines):

```
💾 ========== SAVE & APPLY CHANGES STARTED ==========
📝 Total rules to create: X
🌐 Calling API: createRules...
✅ API Response: ...
🔄 Step 4: Syncing Slot documents...
📤 SYNC REQUEST PAYLOAD:
  Date: 2026-01-29
  Unit IDs: [...]
  Rules count: X
🌐 Calling API: syncSlotsFromRules...
✅ Slot sync SUCCESS
📊 Sync response: { success: true, updated: X }

⚠️ Look for this line:
⚠️ WARNING: Sync updated 0 slots!  ← BAD (means no sync happened)
OR
🎉 Successfully updated X slots!    ← GOOD (sync worked!)
```

### Backend Console (Critical Section):

```
🔵 ========== SYNC SLOTS FROM RULES STARTED ==========
📥 Request payload: { date: '...', unitIdsCount: X, rulesCount: X }
🔄 Processing rule 1/X: { action: '...', price: X, unit: '...', category: '...' }
📦 Query object: ...
🔍 Documents matching query: X      ← CRITICAL NUMBER!

If 0:
⚠️ WARNING: No documents match this query!
   Sample slots: []                 ← Database is empty!

If > 0:
⏰ Filtering by time ranges: X
   Range 18:00-24:00: ... to ...
   ✅ Updated X slots in this range ← SUCCESS!

🏁 ========== SYNC COMPLETE ==========
📊 Total slots updated: X           ← FINAL COUNT (should be > 0!)
```

---

## ✅ SUCCESS CRITERIA

**Sync is WORKING if:**
- ✅ "Documents matching query: X" where X > 0
- ✅ "Total slots updated: X" where X > 0
- ✅ Frontend shows: "Successfully updated X slots!"

**Sync is FAILING if:**
- ❌ "Documents matching query: 0"
- ❌ "Total slots updated: 0"
- ❌ Frontend shows: "WARNING: Sync updated 0 slots!"

---

## 📊 DATABASE VERIFICATION

After Save & Apply, run this in backend terminal:

```bash
cd "C:/Users/vijes/Music/turf application/football-turf-/backend"

node -e "
const mongoose = require('mongoose');
require('dotenv').config();
mongoose.connect(process.env.MONGODB_URI).then(async () => {
  const Slot = require('./models/Slot');
  const SlotRule = require('./models/SlotRule');
  
  console.log('\\n=== SLOTRULES ===');
  const rules = await SlotRule.find({ date_start: new Date('2026-01-29') }).lean();
  console.log('Total rules for today:', rules.length);
  rules.forEach(r => {
    console.log('  Action:', r.action, '| Price:', r.price || 0, '| Category:', r.metadata?.category || 'none', '| Time ranges:', r.time_ranges?.length || 0);
  });
  
  console.log('\\n=== SLOTS ===');
  const slots = await Slot.find({ 
    date: { 
      \$gte: new Date('2026-01-29T00:00:00.000Z'), 
      \$lt: new Date('2026-01-30T00:00:00.000Z') 
    } 
  }).lean();
  console.log('Total slots for today:', slots.length);
  
  // Group by price
  const byPrice = {};
  slots.forEach(s => {
    const p = s.price || 0;
    byPrice[p] = (byPrice[p] || 0) + 1;
  });
  console.log('\\nSlots by price:', byPrice);
  
  // Sample evening slots (18:00-24:00)
  const eveningSlots = slots.filter(s => {
    const hour = new Date(s.startTime).getUTCHours();
    return hour >= 18 && hour <= 23;
  });
  console.log('\\nEvening slots (18:00-24:00):', eveningSlots.length);
  if(eveningSlots.length > 0) {
    console.log('Sample evening slot:', {
      time: eveningSlots[0].startTime,
      price: eveningSlots[0].price,
      category: eveningSlots[0].metadata?.category || eveningSlots[0].category,
      status: eveningSlots[0].status
    });
  }
  
  process.exit(0);
}).catch(e => { console.error(e); process.exit(1); });
"
```

---

## 🎯 EXPECTED RESULTS

### If Everything Works:

**1. Generate creates slots:**
```
Total slots created: 208 (or 288 depending on pricing)
```

**2. Save & Apply syncs them:**
```
Total slots updated: 96 (evening slots for 2 units)
```

**3. Database shows updated prices:**
```
Slots by price: { 565: 112, 4444: 96 }
                   ↑           ↑
                  base      evening
```

### If Sync Fails:

**1. Generate creates slots:**
```
Total slots created: 208
```

**2. Save & Apply fails to sync:**
```
Total slots updated: 0  ← PROBLEM!
```

**3. Database shows only base prices:**
```
Slots by price: { 565: 208 }  ← Evening price not applied!
```

---

## 📝 WHAT TO SHARE

Please provide:

1. **Frontend console** - Full output from "Save & Apply Changes"
2. **Backend console** - Full output from sync endpoint
3. **Database verification** - Output from the node script above
4. **Screenshots** (optional) - If helpful to show UI state

---

**Ready to analyze once you complete the test!**
