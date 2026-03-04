# Category Pricing & Multi-Hour Discount Implementation

**Date:** February 5, 2026  
**Session Summary:** Complete implementation of sport-specific multi-hour discount pricing system

---

## 📋 Table of Contents
1. [Executive Summary](#executive-summary)
2. [Initial Problem](#initial-problem)
3. [Root Cause Analysis](#root-cause-analysis)
4. [Implementation Details](#implementation-details)
5. [Files Modified](#files-modified)
6. [Database Schema Changes](#database-schema-changes)
7. [Bug Fixes Applied](#bug-fixes-applied)
8. [Testing & Verification](#testing--verification)
9. [Future Considerations](#future-considerations)

---

## 🎯 Executive Summary

This session focused on fixing and enhancing the "Category Pricing & Discounts" modal in the SlotDashboard screen. The goal was to:
1. Display correct base prices per sport (fetched from actual slot documents)
2. Allow owners to set multi-hour discounts (2h, 3h, 4h, 5h, 6h)
3. Store discounts per sport in the database
4. Fix cross-sport data pollution issues

**Final Result:** Sport-specific discount configurations are now properly stored in MongoDB's `CategoryPricing` collection, with each sport maintaining its own independent pricing data.

---

## 🔴 Initial Problem

### Symptoms Reported:
1. **Wrong prices displayed** - Modal showed hardcoded prices (₹600, ₹300, ₹358, ₹942) instead of actual slot prices (₹300 morning, ₹1000 evening)
2. **Cross-sport pollution** - When switching from Basketball (₹1000/hr) to Badminton (₹100/hr), the discount price showed ₹1900 (basketball's value) instead of ₹200
3. **CLOSED categories not shown** - Off-peak slots that were closed showed prices instead of "CLOSED"
4. **Save failures** - Mongoose error: "Maps do not support keys that contain '.'" when saving discounts
5. **Toast behind modal** - Error messages appeared behind the discount modal
6. **Input clearing bug** - Pressing backspace in discount input reverted to auto-calculated value

### User Flow:
```
CreateSlots → Set prices per sport → SlotDashboard → "Configure Pricing" → 
Category Pricing Modal → Set multi-hour discounts → Save & Apply
```

---

## 🔍 Root Cause Analysis

### Issue 1: Wrong Prices Displayed
**Cause:** The `getCategoryPrices` API was filtering only 60-minute slots (`durationMinutes === 60`), but CreateSlots generates 30-minute slots.

**Discovery:**
```javascript
// OLD CODE - Only queried 60-min slots
const slots = await Slot.find({
  owner: ownerModel._id,
  durationMinutes: 60,  // ❌ Problem: CreateSlots uses 30-min slots
  ...
});
```

### Issue 2: Cross-Sport Pollution
**Cause:** The `useEffect` watching `selectedSport` was using spread operator `...prev.offpeak` which preserved old `discounts` and `finalPrices` from previous sport.

**Discovery:**
```javascript
// OLD CODE - Kept old discount values
setDiscountConfig(prev => ({
  offpeak: { 
    ...prev.offpeak,  // ❌ Keeps old discounts/finalPrices!
    basePrice: dbPrices.offpeak ? String(dbPrices.offpeak) : '0'
  },
  ...
}));
```

Also, `loadSentSports` loaded from generic `categoryPricing` key instead of sport-specific key.

### Issue 3: Mongoose Map Key Error
**Cause:** The `CategoryPricing` schema used Mongoose `Map` type with default values containing dots:
```javascript
discounts: { type: Map, of: Number, default: { '1.0': 0 } }  // ❌ "1.0" has a dot!
```

Mongoose Maps don't support keys containing "." characters.

### Issue 4: Toast Z-Index
**Cause:** ToastProvider wrapper had no `zIndex`, so it rendered below modals.

### Issue 5: Input Clearing Bug
**Cause:** The `value` prop used `String(finalPrice)` where `finalPrice` was `0` when empty, so it showed "0" instead of empty.

---

## 🛠️ Implementation Details

### 1. Fixed getCategoryPrices API

**File:** `backend/controllers/slotController.js`

**Change:** Query ALL slots (not just 60-min), use the `price` field directly (already hourly rate), and add `categoryStatus` to response.

```javascript
// NEW CODE
exports.getCategoryPrices = async (req, res) => {
  // Query ALL slots, not filtering by durationMinutes
  const slots = await Slot.find({
    owner: ownerModel._id,
    date: { $gte: fromDate, $lt: toDate },
    ...(sport && sport !== 'all' ? { sportType: sport } : {})
  });
  
  // Group by category and determine price + status
  for (const slot of slots) {
    const category = getCategoryFromHour(slotHour);
    if (slot.status === 'closed') {
      closedCount[category]++;
    } else if (slot.price > 0) {
      pricedSlots[category].push(slot.price);
    }
  }
  
  // Return categoryStatus for CLOSED detection
  return res.json({
    categoryPrices: { offpeak, morning, afternoon, evening },
    categoryStatus: { offpeak: 'closed', morning: 'available', ... }
  });
};
```

### 2. Fixed Sport-Specific State Management

**File:** `frontend/screens/SlotDashboardScreen.tsx`

**Change:** Complete reset of `discountConfig` when sport changes, load from sport-specific AsyncStorage key.

```javascript
// NEW CODE - useEffect for sport change
React.useEffect(() => {
  const reloadPricesForSport = async () => {
    const dbPrices = await loadCategoryPricesFromDB();
    
    // Load sport-specific discounts
    const sportKey = `categoryPricing_${selectedSport}`;
    const savedPricingRaw = await AsyncStorage.getItem(sportKey);
    const savedPricing = savedPricingRaw ? JSON.parse(savedPricingRaw) : null;
    
    // COMPLETE RESET - Don't spread previous values!
    setDiscountConfig({
      offpeak: { 
        basePrice: dbPrices.offpeak ? String(dbPrices.offpeak) : '0',
        selectedHours: savedPricing?.offpeak?.selectedHours || 2,
        discounts: savedPricing?.offpeak?.discounts || {},  // Fresh from sport-specific storage
        finalPrices: savedPricing?.offpeak?.finalPrices || {}
      },
      // ... same for morning, afternoon, evening
    });
  };
  reloadPricesForSport();
}, [selectedSport]);
```

### 3. Fixed Mongoose Schema

**File:** `backend/models/CategoryPricing.js`

**Change:** Changed `Map` type to `Schema.Types.Mixed` to allow keys with dots.

```javascript
// OLD
discounts: { type: Map, of: Number, default: { '1.0': 0 } }

// NEW
discounts: { type: mongoose.Schema.Types.Mixed, default: {} }
finalPrices: { type: mongoose.Schema.Types.Mixed, default: {} }
```

### 4. Fixed saveCategoryDiscounts Controller

**File:** `backend/controllers/slotController.js`

**Change:** Use plain objects instead of JavaScript Maps when saving.

```javascript
// OLD - Used Map objects
const finalPricesMap = new Map();
finalPricesMap.set(key, numericValue);
categoryPricing.categories[category].finalPrices = finalPricesMap;

// NEW - Use plain objects
const finalPricesObj = {};
finalPricesObj[key] = numericValue;
categoryPricing.categories[category].finalPrices = finalPricesObj;
```

### 5. Fixed SlotsService API Call

**File:** `frontend/services/slots.ts`

**Change:** Send payload directly, not wrapped in extra object.

```javascript
// OLD - Double-wrapped payload
saveCategoryDiscounts: (discountConfig: any) => 
  api.post('/owner/slots/category-discounts', { discountConfig })

// NEW - Direct payload
saveCategoryDiscounts: (payload: { sport: string; discounts: any }) => 
  api.post('/owner/slots/category-discounts', payload)
```

### 6. Fixed Toast Z-Index

**File:** `frontend/components/common/ToastProvider.tsx`

```javascript
// Added high zIndex to wrapper and toast
wrapper: { ..., zIndex: 99999, elevation: 99999 },
toast: { ..., zIndex: 99999, elevation: 99999 }
```

### 7. Fixed Input Clearing Bug

**File:** `frontend/screens/SlotDashboardScreen.tsx`

```javascript
// Changed finalPrices type to allow string (empty)
interface CategoryPricing {
  finalPrices: { [key: string]: number | string };  // Allow string for empty
}

// Use displayValue for controlled input
const displayValue = finalPrice === undefined || finalPrice === '' ? '' : String(finalPrice);
<TextInput value={displayValue} ... />
```

---

## 📁 Files Modified

| File | Changes |
|------|---------|
| `backend/controllers/slotController.js` | Fixed `getCategoryPrices` query, fixed `saveCategoryDiscounts` to use plain objects, added `CategoryPricing` model import |
| `backend/models/CategoryPricing.js` | Changed `Map` to `Schema.Types.Mixed` for discounts/finalPrices fields |
| `frontend/screens/SlotDashboardScreen.tsx` | Fixed sport-specific state management, input clearing bug, better error handling |
| `frontend/services/slots.ts` | Fixed payload format for `saveCategoryDiscounts` |
| `frontend/components/common/ToastProvider.tsx` | Added high zIndex for toast visibility |

---

## 🗄️ Database Schema Changes

### CategoryPricing Collection

**Before:**
```javascript
{
  discounts: Map<String, Number>,  // Mongoose Map - doesn't support "." in keys
  finalPrices: Map<String, Number>
}
```

**After:**
```javascript
{
  discounts: Mixed,    // Plain object - supports any keys like "2.0", "3.0"
  finalPrices: Mixed   // { "2.0": 550, "3.0": 800 }
}
```

### Sample Document in Database:
```javascript
{
  _id: ObjectId("69842dcdc76c6a6152e44ee4"),
  sport: "basketball",
  owner: ObjectId("6978a060895491f5e7008b4e"),
  categories: {
    offpeak: { basePrice: null, discounts: {}, finalPrices: {} },
    morning: { 
      basePrice: 300, 
      selectedHours: 3,
      discounts: { "2.0": 8, "3.0": 11 },      // 8% off for 2h, 11% off for 3h
      finalPrices: { "2.0": 550, "3.0": 800 }  // Final prices after discount
    },
    afternoon: { basePrice: 300, discounts: {}, finalPrices: {} },
    evening: { 
      basePrice: 1000,
      discounts: { "2.0": 10 },
      finalPrices: { "2.0": 1800, "3.0": 3000 }
    }
  }
}
```

---

## 🐛 Bug Fixes Applied

| Bug | Root Cause | Fix Applied |
|-----|------------|-------------|
| Wrong prices in modal | API filtered 60-min slots only | Query all slots, use `price` field |
| Cross-sport discount pollution | Spread operator kept old values | Complete state reset on sport change |
| "CLOSED" not shown | No status tracking | Added `categoryStatus` to API response |
| Mongoose Map key error | Keys like "2.0" contain dots | Changed to `Schema.Types.Mixed` |
| Toast behind modal | No zIndex on wrapper | Added `zIndex: 99999` |
| Input not clearing | `String(0)` shows "0" | Use `displayValue` with empty string handling |
| Save 400 error | Payload double-wrapped | Send payload directly |

---

## ✅ Testing & Verification

### Database Verification Query:
```javascript
const CategoryPricing = require('./models/CategoryPricing');
const docs = await CategoryPricing.find({}).lean();
// Result: 2 documents (basketball, badminton) with correct data
```

### Verified Data:
- **Basketball:** Morning ₹300/hr, Evening ₹1000/hr, with multi-hour discounts
- **Badminton:** All categories ₹100/hr, with sport-specific discounts

### User Flow Tested:
1. ✅ Create slots for Basketball with prices
2. ✅ Create slots for Badminton with different prices
3. ✅ SlotDashboard shows correct prices per sport
4. ✅ Configure Pricing modal shows correct base prices
5. ✅ Set multi-hour discounts
6. ✅ Save & Apply - success toast appears
7. ✅ Switch sport - prices and discounts reset correctly
8. ✅ Database stores sport-specific data

---

## 🔮 Future Considerations

1. **Apply Discounts to Bookings** - Currently discounts are stored but not yet applied when users make bookings. Need to implement discount lookup during booking calculation.

2. **Load Saved Discounts on Modal Open** - Currently loads from AsyncStorage; could also fetch from database to ensure sync.

3. **Discount Validation** - Add validation to ensure discount price < auto price.

4. **Category Hour Customization** - Schema supports custom hour ranges (startHour, endHour) but UI doesn't expose this yet.

---

## 📝 Key Learnings

1. **Mongoose Maps vs Mixed:** Mongoose `Map` type doesn't support keys with special characters like dots. Use `Schema.Types.Mixed` for flexible object storage.

2. **React State Spread Pitfall:** Using `...prev.category` when updating state preserves old nested values. For complete reset, construct new object without spreading.

3. **AsyncStorage Keys:** For multi-entity data (per sport), use entity-specific keys like `categoryPricing_basketball` instead of generic keys.

4. **Z-Index in React Native:** Toast/alert components need explicit high `zIndex` and `elevation` to appear above modals.

---

## 🏷️ Tags
`#slot-management` `#pricing` `#discounts` `#multi-hour` `#sport-specific` `#mongoose` `#react-native` `#async-storage`

---

*Document created: February 5, 2026*  
*For questions about this implementation, refer to the SlotDashboardScreen.tsx and slotController.js files.*
