# 🐛 Category Tracking Bug - Manual Slot Selection

## Critical Issue Discovered

**User Scenario**: 
1. Set Evening category (6 PM - 12 AM) → CLOSE → `category: 'evening'` ✅
2. Manually select 8-9 PM slot → PRICE ₹500 → `category: ???` ❌

**Problem Location**: 
`CreateSlotsScreen.tsx` - Line 1726 - `addStagedToday()` function

```typescript
// BUG: No category field when manually selecting slots!
setStagedToday(p=> [...p,{
  id,
  hours,
  action,
  price:priceVal,
  scopeLabel, 
  overrideClosed
  // ❌ NO CATEGORY!
}]);
```

## Impact

When user manually selects specific slots, the category metadata is lost:
- Base price slots → `category: 'base'` ✅ (from quickSetBasePrice)
- Category button slots → `category: 'evening'` ✅ (from applyCategoryPricing)
- **Manual selection** → NO CATEGORY ❌ (from addStagedToday)

**Result in Database**:
```javascript
// SlotRule
{
  action: "PRICE",
  price: 500,
  time_ranges: [{ start: "20:00", end: "21:00" }],  // 8-9 PM
  metadata: { sport: "basketball" }  // ❌ No category!
}

// Slot
{
  date: ISODate("2026-01-28T18:30:00.000Z"),
  startTime: ISODate("2026-01-28T20:00:00.000Z"),
  price: 500,
  metadata: { sport: "basketball" }  // ❌ No category!
}
```

## Solution Strategy

### Option 1: Detect Category from Hour Index (RECOMMENDED)

When user manually selects hours, auto-detect which category they fall into:

```typescript
function detectCategory(hourIndices: number[]): string {
  // Category definitions (matches applyCategoryPricing)
  const categories = {
    offpeak: { start: 2, end: 11 },    // 1 AM - 6 AM
    morning: { start: 12, end: 23 },   // 6 AM - 12 PM
    afternoon: { start: 24, end: 35 }, // 12 PM - 6 PM
    evening: { start: 36, end: 47 }    // 6 PM - 12 AM
  };
  
  // Find which category contains these hours
  for (const [catName, range] of Object.entries(categories)) {
    const allInCategory = hourIndices.every(h => h >= range.start && h <= range.end);
    if (allInCategory) return catName;
  }
  
  // If spans multiple categories or outside, return 'custom'
  return 'custom';
}

// In addStagedToday (line 1726):
const detectedCategory = detectCategory(hours);
setStagedToday(p=> [...p,{
  id,
  hours,
  action,
  price:priceVal,
  scopeLabel,
  overrideClosed,
  category: detectedCategory  // ✅ Auto-detect category
}]);
```

### Option 2: Mark as 'custom' for Manual Selections

Simpler approach - always mark manual selections as 'custom':

```typescript
setStagedToday(p=> [...p,{
  id,
  hours,
  action,
  price:priceVal,
  scopeLabel,
  overrideClosed,
  category: 'custom'  // ✅ Explicit category for manual selections
}]);
```

**Pros**: Simple, clear distinction
**Cons**: Loses category context if slots fall within a category range

### Option 3: Inherit from Overlapping Rule (COMPLEX)

Check if the selected hours overlap with an existing category rule and inherit that category:

```typescript
function detectCategoryFromExisting(hourIndices: number[]): string {
  // Find existing rules that overlap these hours
  const overlappingRule = existingRules.find(r => {
    // Check if r overlaps with hourIndices and has category
    return r.metadata?.category;
  });
  return overlappingRule?.metadata?.category || 'custom';
}
```

**Pros**: Most accurate - inherits from existing rule
**Cons**: Complex, depends on rule order

## Recommended Fix

**Use Option 1** (Auto-detect with fallback to 'custom'):

```typescript
function detectCategoryFromHours(hourIndices: number[]): string {
  if (!hourIndices || hourIndices.length === 0) return 'custom';
  
  // Category hour ranges (matching applyCategoryPricing)
  const offpeakRange = { start: 2, end: 11 };   // 1 AM - 6 AM
  const morningRange = { start: 12, end: 23 };  // 6 AM - 12 PM
  const afternoonRange = { start: 24, end: 35 }; // 12 PM - 6 PM
  const eveningRange = { start: 36, end: 47 };  // 6 PM - 12 AM
  
  const allInOffpeak = hourIndices.every(h => h >= offpeakRange.start && h <= offpeakRange.end);
  if (allInOffpeak) return 'offpeak';
  
  const allInMorning = hourIndices.every(h => h >= morningRange.start && h <= morningRange.end);
  if (allInMorning) return 'morning';
  
  const allInAfternoon = hourIndices.every(h => h >= afternoonRange.start && h <= afternoonRange.end);
  if (allInAfternoon) return 'afternoon';
  
  const allInEvening = hourIndices.every(h => h >= eveningRange.start && h <= eveningRange.end);
  if (allInEvening) return 'evening';
  
  // Spans multiple categories or midnight hour
  return 'custom';
}

// In addStagedToday:
const detectedCategory = detectCategoryFromHours(hours);
console.log('🏷️ Detected category for manual selection:', detectedCategory, 'hours:', hours);

if(editingTodayId){
  setStagedToday(p=> p.map(item=> 
    item.id===editingTodayId
      ? { ...item, id, hours, action, price:priceVal, scopeLabel, overrideClosed: action==='PRICE'? overrideClosed : item.overrideClosed, category: detectedCategory }
      : item
  ));
  setEditingTodayId(undefined);
} else {
  console.log('🔵 Adding to stagedToday:', action, 'hours:', hours.length, 'category:', detectedCategory);
  setStagedToday(p=> [...p,{
    id,
    hours,
    action,
    price:priceVal,
    scopeLabel,
    overrideClosed,
    category: detectedCategory  // ✅ Auto-detected category
  }]);
}
```

## Expected Behavior After Fix

**Scenario: Evening CLOSE + 8-9 PM PRICE Override**

1. **User applies Evening → CLOSE**:
   - Hours: [36, 37, 38, ..., 47] (6 PM - 12 AM)
   - Category: 'evening'
   - All evening slots: `{ status: 'closed', metadata: { category: 'evening' } }`

2. **User manually selects 8-9 PM → PRICE ₹500**:
   - Hours: [40, 41] (8:00 PM - 9:00 PM)
   - Auto-detected category: 'evening' (falls within evening range)
   - Those 2 slots: `{ price: 500, status: 'available', metadata: { category: 'evening' } }`

3. **Database Result**:
```javascript
// All 6 PM - 12 AM slots have category: 'evening'
// But 8-9 PM slots are priced instead of closed
db.slots.find({ 'metadata.category': 'evening' })
// Returns:
// - 6 PM - 8 PM: { status: 'closed', price: 0, category: 'evening' }
// - 8 PM - 9 PM: { status: 'available', price: 500, category: 'evening' } ✅
// - 9 PM - 12 AM: { status: 'closed', price: 0, category: 'evening' }
```

## Benefits

1. ✅ **Consistent Category Tracking**: All slots have category regardless of how they're set
2. ✅ **Smart Detection**: Auto-detects category from hour range
3. ✅ **Flexible**: Falls back to 'custom' for complex selections
4. ✅ **Queryable**: Can find all evening slots including overrides
5. ✅ **Analytics**: Revenue by category includes manually adjusted slots

## Categories

- `base` - Applied via quickSetBasePrice
- `offpeak` - 1 AM - 6 AM (indices 2-11)
- `morning` - 6 AM - 12 PM (indices 12-23)
- `afternoon` - 12 PM - 6 PM (indices 24-35)
- `evening` - 6 PM - 12 AM (indices 36-47)
- `custom` - Spans multiple categories or special hours
