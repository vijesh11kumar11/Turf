# 🎯 Category Pricing - Database Implementation Complete

## 📋 What Was Implemented

### **Backend - Database Storage**

#### **1. New Model: CategoryPricing.js**
- **Location**: `backend/models/CategoryPricing.js`
- **Purpose**: Store flexible time-based pricing categories in MongoDB
- **Features**:
  - Per-owner, per-sport configuration
  - 4 categories: Off Peak, Morning, Afternoon, Evening
  - **Flexible hour ranges** (can be customized)
  - Base price + discount structure
  - Final calculated prices

#### **2. New Controller: categoryPricingController.js**
- **Location**: `backend/controllers/categoryPricingController.js`
- **APIs**:
  1. `GET /owner/category-pricing` - Get config (auto-creates if missing)
  2. `POST /owner/category-pricing` - Update full configuration
  3. `PATCH /owner/category-pricing/hours` - Update specific category hours

#### **3. Updated Routes**
- **Location**: `backend/routes/owner.js`
- Added 3 new endpoints under `/owner/category-pricing`

---

## 🎨 Frontend Integration

### **Updated Services**
- **Location**: `frontend/services/slots.ts`
- **New methods**:
  ```typescript
  SlotsService.getCategoryPricing(sport?)
  SlotsService.updateCategoryPricing({ sport, categories })
  SlotsService.updateCategoryHours({ sport, category, startHour, endHour })
  ```

---

## 📊 Category Hour Ranges (Default)

| Category | Icon | Default Hours | Time Range | Default Price |
|----------|------|---------------|------------|---------------|
| **Off Peak** | 🌙 | 1 AM - 6 AM | Indices 2-11 | ₹600 |
| **Morning** | ☀️ | 6 AM - 12 PM | Indices 12-23 | ₹800 |
| **Afternoon** | 🌤️ | 12 PM - 6 PM | Indices 24-35 | ₹1000 |
| **Evening** | 🌆 | 6 PM - 12 AM | Indices 36-47 | ₹1200 |

### **✅ Now Flexible!**
You can change Evening to be 7 PM - 11:30 PM:
```javascript
{
  category: 'evening',
  startHour: 19,  // 7 PM
  endHour: 23.5   // 11:30 PM (or 24 for midnight)
}
```

---

## 🔄 How It Works Now

### **Old Flow (AsyncStorage Only)** ❌
```
1. User configures categories in Slot Dashboard
2. Saved to AsyncStorage only
3. Lost when clearing browser data
4. Can't fetch from other devices
5. No persistence across sessions
```

### **New Flow (Database)** ✅
```
1. User configures categories in Slot Dashboard
   ↓
2. Calls: SlotsService.updateCategoryPricing(config)
   ↓
3. Saved to MongoDB (CategoryPricing collection)
   ↓
4. Linked to owner + sport
   ↓
5. Can be fetched anytime: SlotsService.getCategoryPricing('basketball')
   ↓
6. Persistent across devices and sessions
```

---

## 🎯 Usage Examples

### **1. Get Category Config**
```typescript
// Load for current sport
const response = await SlotsService.getCategoryPricing('basketball');
const config = response.data.config;

// Access categories
console.log(config.categories.evening.basePrice); // 1200
console.log(config.categories.evening.startHour); // 18 (6 PM)
console.log(config.categories.evening.endHour);   // 24 (12 AM)
```

### **2. Update Full Configuration**
```typescript
await SlotsService.updateCategoryPricing({
  sport: 'basketball',
  categories: {
    offpeak: { 
      startHour: 1, endHour: 6, 
      basePrice: 600, 
      discounts: { '1.0': 0, '1.5': 10 },
      finalPrices: { '1.0': 600, '1.5': 540 }
    },
    morning: { ... },
    afternoon: { ... },
    evening: { 
      startHour: 19,    // Changed to 7 PM
      endHour: 23.5,    // Changed to 11:30 PM
      basePrice: 1000,  // Changed price
      ...
    }
  }
});
```

### **3. Update Just Evening Hours**
```typescript
// User wants Evening to be 7 PM - 11:30 PM instead of 6 PM - 12 AM
await SlotsService.updateCategoryHours({
  sport: 'basketball',
  category: 'evening',
  startHour: 19,   // 7 PM
  endHour: 23.5    // 11:30 PM
});
```

---

## 🔧 Next Steps for Frontend

### **Update CreateSlotsScreen.tsx**

Replace AsyncStorage loading with database:

```typescript
// OLD (lines 118-120)
const savedPricing = await AsyncStorage.getItem('categoryPricing');
if (savedPricing) {
  setCategoryPricing(JSON.parse(savedPricing));
}

// NEW
const response = await SlotsService.getCategoryPricing(selectedSport);
if (response.data?.config) {
  setCategoryPricing(response.data.config.categories);
}
```

### **Update applyCategoryPricing function**

Use flexible hours from database:

```typescript
const applyCategoryPricing = async (category: 'offpeak' | 'morning' | 'afternoon' | 'evening') => {
  // Load from database
  const response = await SlotsService.getCategoryPricing(selectedSport);
  const config = response.data?.config;
  
  if (!config) {
    Alert.alert('No Config', 'Please configure categories first');
    return;
  }
  
  const categoryData = config.categories[category];
  
  // Use flexible hours from database instead of hardcoded
  const startHour = categoryData.startHour;  // e.g., 19 (7 PM)
  const endHour = categoryData.endHour;      // e.g., 23.5 (11:30 PM)
  
  // Convert to half-hour indices
  const startIdx = startHour * 2;
  const endIdx = endHour * 2;
  const hours = Array.from({length: endIdx - startIdx}, (_, i) => startIdx + i);
  
  // Apply pricing to these slots
  setStagedToday(p => [...p, {
    id: 'td-' + Date.now(),
    hours: hours,
    action: 'PRICE',
    price: categoryData.finalPrice || categoryData.basePrice,
    scopeLabel: `${categoryData.icon} ${categoryData.name} (${startHour}:00-${endHour}:00) Price ₹${categoryData.basePrice}`
  }]);
};
```

---

## 📊 Database Schema

```javascript
{
  _id: ObjectId("..."),
  owner: ObjectId("..."),
  sport: "basketball",
  categories: {
    offpeak: {
      name: "Off Peak",
      icon: "🌙",
      startHour: 1,
      endHour: 6,
      basePrice: 600,
      selectedHours: 1,
      selectedMinutes: 0,
      discounts: Map { "1.0" => 0, "1.5" => 10 },
      finalPrices: Map { "1.0" => 600, "1.5" => 540 }
    },
    morning: { ... },
    afternoon: { ... },
    evening: {
      name: "Evening",
      icon: "🌆",
      startHour: 19,      // ✅ Flexible!
      endHour: 23.5,      // ✅ Flexible!
      basePrice: 1000,
      selectedHours: 1,
      selectedMinutes: 0,
      discounts: Map { "1.0" => 0 },
      finalPrices: Map { "1.0" => 1000 }
    }
  },
  createdAt: ISODate("..."),
  updatedAt: ISODate("...")
}
```

---

## ✅ Benefits

1. **Persistent Storage** - Saved in MongoDB, not AsyncStorage
2. **Multi-Device Support** - Access from anywhere
3. **Per-Sport Configuration** - Different categories for basketball vs football
4. **Flexible Hours** - Change 7 PM slot individually within evening category
5. **Future-Ready** - Can be fetched in Slot Dashboard
6. **Audit Trail** - Timestamps for when configs changed

---

## 🔒 Security

- All endpoints require authentication (`authenticate` middleware)
- Scoped to owner only (can't access other owner's configs)
- Validated category names (only offpeak/morning/afternoon/evening)
- Hour ranges validated (0-24)

---

## 🚀 Ready to Use!

**Backend is ready.** Now update frontend to:
1. Replace AsyncStorage with API calls
2. Use flexible hours from database
3. Show/edit category hour ranges in Slot Dashboard

Would you like me to update the frontend code next?
