# 🎯 Category Pricing Flow Analysis

## Current Implementation Status

### ✅ What Works
1. **Base Price**: Setting base price for all open slots works correctly
2. **Sync Mechanism**: Slot documents sync correctly with SlotRule changes
3. **Sport Filtering**: Per-sport pricing applies to correct units

### ❌ What's Missing
**Category metadata is NOT currently stored in SlotRule or Slot documents!**

## Current Flow (Base Price)

### Frontend: `quickSetBasePrice()`
```typescript
// Lines 1854-1881
const newStaged = {
  id:'td-'+(Date.now()), 
  hours:openSegs,  // Array of half-hour indices
  action:'PRICE', 
  price:parseFloat(todayBasePrice), 
  scopeLabel:`All Open Segments Price ₹${todayBasePrice}`
  // ❌ NO CATEGORY FIELD!
};
setStagedToday(p=> [...p, newStaged]);
```

### Frontend: `applyCategoryPricing(category)`
```typescript
// Lines 1889-1947
setStagedToday(p => [...p, {
  id: 'td-' + (p.length + 1),
  hours: openHours,  // Filtered by category time range
  action: 'PRICE',
  price: categoryData.finalPrice,
  scopeLabel: `${label} Price ₹${categoryData.finalPrice}`
  // ❌ NO CATEGORY FIELD!
}]);
```

**Problem**: Category information (offpeak/morning/afternoon/evening) is lost after selection!

### Frontend: `saveTodayChanges()` Conversion
```typescript
// Lines 2262-2275
stagedToday.forEach(st=> {
  if(st.action!=='PRICE') return;
  const ranges = buildTodayRanges(st.hours);  // Converts indices to HH:MM
  baseRules.push({ 
    action: 'PRICE', 
    price: st.price, 
    date_start: todayISO, 
    date_end: todayISO, 
    days_of_week: bitMask, 
    time_ranges: ranges,  // [{start:"12:00", end:"18:00"}]
    exclusions: [] 
    // ❌ NO CATEGORY OR METADATA!
  });
});
```

### Frontend: Adding Metadata
```typescript
// Lines 2293-2303
// Metadata is added BUT only with sport, NOT category!
finalRules = baseRules.map(r=> ({ 
  ...r, 
  metadata: { sport: sportFromUnit }  // ❌ Only sport, no category!
}));
```

### Backend: SlotRule Storage
```javascript
// SlotRule.js model has:
metadata: { type: mongoose.Schema.Types.Mixed, default: {} }
// ✅ Can store category, but frontend never sends it!
```

### Backend: Sync to Slot Documents
```javascript
// slotController.js syncSlotsFromRules
// Lines 766-795
const { action, price, time_ranges, unit } = rule;
// ❌ Doesn't extract or preserve category from rule.metadata!

if(action === 'PRICE') {
  updateData = { status: 'available', price };
  // ❌ Doesn't update slot.metadata with category!
}
```

## Required Changes

### 1. Frontend: Add Category to Staged Items

**quickSetBasePrice (line 1854):**
```typescript
const newStaged = {
  id:'td-'+(Date.now()), 
  hours:openSegs, 
  action:'PRICE', 
  price:parseFloat(todayBasePrice), 
  scopeLabel:`All Open Segments Price ₹${todayBasePrice}`,
  category: 'base'  // ✅ ADD THIS
};
```

**applyCategoryPricing (line 1926):**
```typescript
setStagedToday(p => [...p, {
  id: 'td-' + (p.length + 1),
  hours: openHours,
  action: 'PRICE',
  price: categoryData.finalPrice,
  scopeLabel: `${label} Price ₹${categoryData.finalPrice}`,
  category: category  // ✅ ADD THIS (offpeak/morning/afternoon/evening)
}]);
```

### 2. Frontend: Pass Category in Metadata

**saveTodayChanges (line 2265):**
```typescript
stagedToday.forEach(st=> {
  if(st.action!=='PRICE') return;
  const ranges = buildTodayRanges(st.hours);
  baseRules.push({ 
    action: 'PRICE', 
    price: st.price, 
    date_start: todayISO, 
    date_end: todayISO, 
    days_of_week: bitMask, 
    time_ranges: ranges,
    exclusions: [],
    metadata: { category: st.category || 'base' }  // ✅ ADD THIS
  });
});
```

**Final metadata merge (line 2293):**
```typescript
finalRules = baseRules.map(r=> ({ 
  ...r, 
  metadata: { 
    sport: sportFromUnit,
    ...r.metadata  // ✅ Preserve category from base rule
  }
}));
```

### 3. Backend: Preserve Category in Sync

**slotController.js syncSlotsFromRules (line 773):**
```javascript
for(let i = 0; i < rules.length; i++) {
  const rule = rules[i];
  const { action, price, time_ranges, unit, metadata } = rule;  // ✅ Extract metadata
  
  console.log('🔄 Processing rule', (i+1) + '/' + rules.length + ':', { 
    action, 
    price, 
    unit, 
    time_ranges_count: time_ranges?.length || 0,
    category: metadata?.category || 'none'  // ✅ Log category
  });
  
  // ...
  
  if(action === 'PRICE') {
    updateData = { 
      status: 'available', 
      price,
      'metadata.category': metadata?.category || 'base'  // ✅ Update category
    };
  }
}
```

## Expected Flow After Fix

### Scenario 1: Base Price Only
```
User sets base price ₹332
↓
Frontend: quickSetBasePrice() → category: 'base'
↓
SlotRule created: { price: 332, metadata: { sport: 'basketball', category: 'base' } }
↓
Slot updated: { price: 332, metadata: { sport: 'basketball', category: 'base' } }
```

### Scenario 2: Category Override
```
User sets base price ₹332 (applies to all slots)
↓
SlotRule: { price: 332, metadata: { category: 'base' } }
↓
User selects Evening category (6 PM - 12 AM) → Close
↓
Frontend: applyCategoryPricing('evening') → action: 'CLOSE', category: 'evening'
↓
SlotRule created: { action: 'CLOSE', time_ranges: [{start:"18:00", end:"24:00"}], metadata: { sport: 'basketball', category: 'evening' } }
↓
Slot updated: { status: 'closed', price: 0, metadata: { sport: 'basketball', category: 'evening' } }
```

### Scenario 3: Category Price Override
```
User sets base price ₹500
↓
User selects Morning category (6 AM - 12 PM) → price ₹800
↓
Frontend: applyCategoryPricing('morning') → price: 800, category: 'morning'
↓
SlotRule created: { price: 800, time_ranges: [{start:"06:00", end:"12:00"}], metadata: { category: 'morning' } }
↓
Slots updated:
  - 6 AM - 12 PM slots: { price: 800, metadata: { category: 'morning' } }  ✅
  - Other slots: { price: 500, metadata: { category: 'base' } }  ✅
```

## Database Query Benefits

With category metadata, you can query:

```javascript
// Get all base price slots
db.slots.find({ 'metadata.category': 'base' })

// Get all morning slots
db.slots.find({ 'metadata.category': 'morning' })

// Get all slots for basketball that are NOT base price
db.slots.find({ 
  'metadata.sport': 'basketball',
  'metadata.category': { $ne: 'base' }
})
```

## Logging Points

### Frontend
1. ✅ quickSetBasePrice: Log category='base'
2. ✅ applyCategoryPricing: Log category=selected
3. ✅ saveTodayChanges: Log metadata in baseRules
4. ✅ CREATE RULES payload: Show category in metadata

### Backend
1. ✅ syncSlotsFromRules: Log category from rule metadata
2. ✅ Update query: Show category being set
3. ✅ Update result: Confirm category saved

## Next Steps
1. Add category field to stagedToday items
2. Pass category in metadata when creating rules
3. Update backend sync to preserve category in slots
4. Add comprehensive logging
5. Test complete workflow
