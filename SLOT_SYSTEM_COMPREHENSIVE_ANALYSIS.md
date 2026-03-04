# Slot System Comprehensive Analysis

**DATE**: Analysis of Full Slot Management System  
**SCOPE**: Frontend → Backend → Database Data Flow

---

## 🏗️ System Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                           SLOT MANAGEMENT SYSTEM                                      │
├────────────────────────────────┬────────────────────────────────────────────────────┤
│          FRONTEND              │                   BACKEND                           │
├────────────────────────────────┼────────────────────────────────────────────────────┤
│  CreateSlotsScreen.tsx         │  slotController.js                                 │
│  (5078 lines)                  │  slotGenerationHelper.js                           │
│  - Today/Week/Custom modes     │  - generateSlots()                                 │
│  - Rule staging & saving       │  - getCategoryPrices()                             │
│  - Slot generation trigger     │  - saveCategoryDiscounts()                         │
│                                │                                                     │
│  SlotDashboardScreen.tsx       │  Routes:                                           │
│  (1670 lines)                  │  - POST /owner/slots/generate                      │
│  - View stats & timeline       │  - GET  /owner/slots/category-prices               │
│  - Category pricing modal      │  - POST /owner/slots/category-discounts            │
│  - Sport filtering             │  - GET  /owner/slots (listOwnerSlots)              │
│                                │  - DELETE /owner/slots (deleteOwnerSlots)          │
├────────────────────────────────┼────────────────────────────────────────────────────┤
│  useSlotGenerationForm.ts      │                   DATABASE                          │
│  (347 lines)                   ├────────────────────────────────────────────────────┤
│  - Submit logic abstraction    │  Slot (actual 30-min time segments)                │
│  - Mode-specific payload       │  SlotRule (PRICE/CLOSE rules for today/week/custom)│
│  - Error handling              │  CategoryPricing (multi-hour discounts per sport)  │
│                                │  TodaySlotHistory (auto-archived old slots)        │
└────────────────────────────────┴────────────────────────────────────────────────────┘
```

---

## 📁 Key Files Summary

### Frontend

| File | Lines | Purpose |
|------|-------|---------|
| `CreateSlotsScreen.tsx` | 5078 | Main screen for creating slots (Today/Week/Custom modes) |
| `SlotDashboardScreen.tsx` | 1670 | Dashboard showing slot stats, timeline, category pricing |
| `useSlotGenerationForm.ts` | 347 | Hook for slot generation form submission logic |
| `services/slots.ts` | 55 | API service layer - all slot-related API calls |

### Backend

| File | Lines | Purpose |
|------|-------|---------|
| `controllers/slotController.js` | 1515 | Main controller - generate, list, update, delete slots |
| `controllers/slotGenerationHelper.js` | 365 | Core slot generation loop logic |
| `models/Slot.js` | 47 | Slot document schema (actual bookable segments) |
| `models/SlotRule.js` | 53 | Rule schema (PRICE/CLOSE rules) |
| `models/CategoryPricing.js` | 70 | Multi-hour discount pricing schema |
| `models/TodaySlotHistory.js` | 23 | Archived slot history (15-day TTL) |

---

## 🗃️ Database Models

### 1. Slot Model (Actual Bookable Segments)

```javascript
{
  owner: ObjectId,           // Owner reference
  turf: ObjectId,            // Turf reference
  unit: ObjectId,            // TurfUnit (court/net) reference
  sportType: String,         // 'football', 'basketball', etc.
  metadata: Mixed,           // { sport: 'basketball', category: 'morning' }
  date: Date,                // IST midnight truncated
  startTime: Date,           // UTC timestamp
  endTime: Date,             // UTC timestamp
  durationMinutes: Number,   // 30, 60, or 120
  price: Number,             // HOURLY rate (same for all durations)
  baseComparisonPrice: Number, // For discount display
  category: String,          // 'offpeak', 'morning', 'afternoon', 'evening'
  status: String,            // 'available', 'reserved', 'booked', 'closed'
  reservedByUser: ObjectId,
  bookedByUser: ObjectId,
  paidAt: Date,
  pricingMeta: {
    dayType: String,         // 'weekday' or 'weekend'
    timeBand: String,        // 'day' or 'evening'
    durationGroup: String,
    managedTag: String
  }
}

// Unique Index (prevents duplicate slots)
{ owner, turf, unit, startTime, durationMinutes } (unique)
```

### 2. SlotRule Model (Pricing/Closing Rules)

```javascript
{
  owner: ObjectId,
  turf: ObjectId,
  unit: ObjectId,            // For sport-isolated rules
  sport: String,             // Sport name for filtering
  mode: String,              // 'today', 'week', 'custom'
  date: Date,                // Single date for today mode
  category: String,          // 'offpeak', 'morning', 'afternoon', 'evening', 'base'
  metadata: Mixed,           // { sport: 'basketball', ... }
  action: String,            // 'CLOSE' or 'PRICE'
  price: Number,             // Required if action='PRICE'
  date_start: Date,
  date_end: Date,
  days_of_week: Number,      // 7-bit bitmask (Mon=bit0, Sun=bit6)
  time_ranges: [{ start: 'HH:MM', end: 'HH:MM' }],
  exclusions: [Date],
  priority: Number,          // Higher = more specific
  status: String,            // 'ACTIVE' or 'DRAFT'
  locked: Boolean
}
```

### 3. CategoryPricing Model (Multi-Hour Discounts)

```javascript
{
  owner: ObjectId,
  sport: String,             // 'all', 'football', 'basketball', etc.
  categories: {
    offpeak: {
      name: String,          // 'Off Peak'
      icon: String,          // '🌙'
      startHour: Number,     // 1 (AM)
      endHour: Number,       // 6 (AM)
      basePrice: Number,     // 600 (1-hour price)
      selectedHours: Number, // 2 (default duration selection)
      selectedMinutes: Number, // 0
      // Mixed type allows keys like "2.0", "2.5", "3.0"
      discounts: { "2.0": 8, "3.0": 11 },      // Discount % per duration
      finalPrices: { "2.0": 550, "3.0": 800 }  // Final price per duration
    },
    morning: { ... },
    afternoon: { ... },
    evening: { ... }
  }
}
```

### 4. TodaySlotHistory Model (Auto-Archive)

```javascript
{
  owner: ObjectId,
  turf: ObjectId,
  date: Date,              // The specific archived date
  sportType: String,       // 'basketball', 'football', etc.
  rules: [Mixed],          // Archived rules from that day
  slotCount: Number,       // How many slots were generated
  archived_at: Date        // When archived
}

// TTL Index: Auto-delete after 15 days
{ archived_at: 1 } (expireAfterSeconds: 1296000)
```

---

## 🔄 Data Flow: Today Mode Slot Creation

### Step 1: Frontend - CreateSlotsScreen

```
User Actions:
1. Select sport (basketball, football, etc.)
2. Select time segments (half-hour grid 0-47)
3. Set prices for each category
4. Click "Save & Apply Changes"
```

### Step 2: Frontend - saveTodayChanges()

```typescript
// Location: CreateSlotsScreen.tsx lines 2410-2700

saveTodayChanges():
  1. Build stagedToday[] array with:
     - action: 'PRICE' or 'CLOSE'
     - hours: [0-47] segment indices
     - price: number (if PRICE)
     - category: 'morning', 'afternoon', etc.
  
  2. Delete existing rules for today (same category/sport)
  
  3. Create new SlotRules via SlotsService.createRules()
  
  4. Call SlotsService.syncSlotsFromRules() to update Slot documents
```

### Step 3: Frontend - useSlotGenerationForm.submit()

```typescript
// Location: useSlotGenerationForm.ts lines 45-280

submit():
  1. Build request body:
     {
       mode: 'today',
       singleDayPricing: { '30': price30, '60': price60, '120': price120 },
       unitIds: [...selectedUnitIds],
       durations: [30, 60, 120],
       eveningCutoff: '18:00',
       closeHours: [...]
     }
  
  2. POST /owner/slots/generate
  
  3. On success: Save to AsyncStorage for dashboard
```

### Step 4: Backend - generateSlots()

```javascript
// Location: slotController.js lines 20-280

generateSlots():
  1. Validate owner JWT and role
  
  2. Parse date range (today/tomorrow/week/custom)
  
  3. Get target units (TurfUnit references)
  
  4. Auto-archive old slots (runs async in background)
  
  5. Call performSlotGeneration():
     - Loop through each day in range
     - Loop through hours 0-23
     - Loop through minutes [0, 30]
     - Loop through durations [30, 60, 120]
     - Create Slot document for each combination
  
  6. Return stats: { created, duplicates, skippedNoPrice, otherErrors }
```

### Step 5: Backend - performSlotGeneration()

```javascript
// Location: slotGenerationHelper.js lines 12-230

performSlotGeneration():
  for each day:
    for each hour (0-23):
      for each minute (0, 30):
        for each duration (30, 60, 120):
          
          // IST to UTC conversion
          IST hour → UTC hour (subtract 5h 30m)
          
          // Price lookup
          price = singleDayPricing[duration] || patternPricing[dayType][band][duration]
          
          // Category determination (based on IST hour)
          category = getTimeCategory(istHour):
            0-5:59  → 'offpeak'
            6-11:59 → 'morning'
            12-17:59 → 'afternoon'
            18-23:59 → 'evening'
          
          // Create Slot document
          {
            owner, turf, unit,
            sportType,
            date: IST midnight,
            startTime: UTC timestamp,
            endTime: UTC timestamp,
            durationMinutes,
            price,        // Stored as HOURLY rate
            category,
            status: 'available' or 'closed'
          }
          
          // Batch insert (500 at a time)
          Slot.insertMany(batch)
```

---

## 🔄 Data Flow: Category Pricing Modal

### Step 1: Load Prices - SlotDashboardScreen

```typescript
// Location: SlotDashboardScreen.tsx lines 205-235

loadCategoryPricesFromDB():
  1. GET /owner/slots/category-prices?sport=${selectedSport}
  
  2. Response:
     {
       categoryPrices: { offpeak: 600, morning: 800, afternoon: 1000, evening: 1200 },
       categoryStatus: { offpeak: 'available', morning: 'closed', ... }
     }
  
  3. Merge with AsyncStorage discounts (sport-specific key)
```

### Step 2: Backend - getCategoryPrices()

```javascript
// Location: slotController.js lines 703-815

getCategoryPrices():
  1. Query all Slots for today (including closed)
     Slot.find({ owner, date: today, sportType: sport })
  
  2. Group by category:
     categoryData[cat] = { prices: [], closedCount, totalCount }
  
  3. Determine status per category:
     - If all slots closed → 'closed'
     - If has prices → calculate most common price (mode)
     - If no slots → 'no_slots'
  
  4. Return: { categoryPrices, categoryStatus }
```

### Step 3: Save Discounts - SlotDashboardScreen

```typescript
// Location: SlotDashboardScreen.tsx lines 1011-1050

handleSaveDiscount():
  1. Build payload:
     {
       sport: selectedSport,
       discounts: {
         offpeak: { basePrice, selectedHours, discounts: {}, finalPrices: {} },
         morning: { ... },
         afternoon: { ... },
         evening: { ... }
       }
     }
  
  2. Save to AsyncStorage: categoryPricing_${sport}
  
  3. POST /owner/slots/category-discounts
```

### Step 4: Backend - saveCategoryDiscounts()

```javascript
// Location: slotController.js lines 819-960

saveCategoryDiscounts():
  1. Find or create CategoryPricing document
     CategoryPricing.findOne({ owner, sport }) || new CategoryPricing()
  
  2. For each category (offpeak, morning, afternoon, evening):
     - Extract basePrice, selectedHours, selectedMinutes
     - Store finalPrices as plain object (Mixed type)
     - Store discounts as plain object (Mixed type)
     - Example: { "2.0": 550, "3.0": 800 }
  
  3. Save to database:
     categoryPricing.markModified('categories')
     categoryPricing.save()
```

---

## 🎯 Key State Management

### SlotDashboardScreen State

```typescript
// Core state
const [slots, setSlots] = useState<any[]>([]);           // Actual Slot documents
const [layoutUnits, setLayoutUnits] = useState<any[]>([]); // TurfUnits for sport filter
const [selectedSport, setSelectedSport] = useState<string>('all');

// Category pricing modal
const [discountConfig, setDiscountConfig] = useState<DiscountConfig>({
  offpeak: { basePrice: '0', selectedHours: 2, selectedMinutes: 0, discounts: {}, finalPrices: {} },
  morning: { ... },
  afternoon: { ... },
  evening: { ... }
});
const [categoryStatus, setCategoryStatus] = useState<Record<string, string>>({
  offpeak: 'available', morning: 'available', afternoon: 'available', evening: 'available'
});

// Modal visibility
const [showDiscountModal, setShowDiscountModal] = useState(false);
const [savingDiscount, setSavingDiscount] = useState(false);
```

### CreateSlotsScreen State

```typescript
// Mode management
const [mode, setMode] = useState<'today'|'week'|'custom'>('today');

// Today mode slots (48 half-hour segments)
type TodaySlot = { idx: number; status: 'open'|'closed'|'priced'; price?: number; ... };
const [todaySlots, setTodaySlots] = useState<TodaySlot[]>(...);
const [todaySelected, setTodaySelected] = useState<number[]>([]);
const [todayEditorMode, setTodayEditorMode] = useState<'PRICE'|'CLOSE'|'OPEN'>('PRICE');

// Staged rules (before saving)
type StagedToday = { id: string; hours: number[]; action: 'CLOSE'|'PRICE'|'OPEN'; price?: number; category?: string; ... };
const [stagedToday, setStagedToday] = useState<StagedToday[]>([]);

// Sport selection
const [selectedSports, setSelectedSports] = useState<string[]>([]);
const [selectedUnitIds, setSelectedUnitIds] = useState<string[]>([]);
```

---

## 🕐 Time Categories

| Category | IST Hours | Icon | Default Price |
|----------|-----------|------|---------------|
| Off Peak | 1 AM - 6 AM | 🌙 | ₹600/hr |
| Morning | 6 AM - 12 PM | ☀️ | ₹800/hr |
| Afternoon | 12 PM - 6 PM | 🌤️ | ₹1000/hr |
| Evening | 6 PM - 12 AM | 🌆 | ₹1200/hr |

### Category Determination Logic

```javascript
// slotGenerationHelper_utils.js

function getTimeCategory(istHour, istMinute) {
  const totalMinutes = istHour * 60 + istMinute;
  
  if (totalMinutes >= 60 && totalMinutes < 360) return 'offpeak';    // 1:00 - 5:59
  if (totalMinutes >= 360 && totalMinutes < 720) return 'morning';   // 6:00 - 11:59
  if (totalMinutes >= 720 && totalMinutes < 1080) return 'afternoon';// 12:00 - 17:59
  return 'evening';  // 18:00 - 23:59, 0:00 - 0:59
}
```

---

## 🌍 Timezone Handling

### IST ↔ UTC Conversion

```javascript
// IST is UTC+5:30 (330 minutes ahead)

// IST to UTC (for storage)
const istMinutes = hour * 60 + minute;
const utcMinutes = istMinutes - 330;
const normalizedUtcMinutes = ((utcMinutes % 1440) + 1440) % 1440;

// UTC to IST (for display)
const utcTotalMinutes = utcHour * 60 + utcMinute;
const istTotalMinutes = (utcTotalMinutes + 330) % 1440;
const istHour = Math.floor(istTotalMinutes / 60);
```

### Date Handling

- **Slot.date**: Stored as IST midnight (for grouping by IST day)
- **Slot.startTime/endTime**: Stored as UTC timestamps
- **SlotRule.date_start/date_end**: Stored as UTC

---

## 🔗 API Endpoints

| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | `/owner/slots/generate` | Generate slot documents |
| GET | `/owner/slots` | List owner's slots (with date filter) |
| DELETE | `/owner/slots` | Delete all owner slots |
| GET | `/owner/slots/category-prices` | Get prices from actual slots |
| POST | `/owner/slots/category-discounts` | Save multi-hour discounts |
| GET | `/owner/slot-rules` | List pricing rules |
| POST | `/owner/slot-rules` | Create new rules |
| PATCH | `/owner/slot-rules/:id` | Update rule |
| DELETE | `/owner/slot-rules/:id` | Delete rule |
| GET | `/owner/slots/check-today-cleanup` | Check for old rules to archive |

---

## 📊 Unique Indexes & Constraints

### Slot Uniqueness
```javascript
// Prevents duplicate slot creation
{ owner: 1, turf: 1, unit: 1, startTime: 1, durationMinutes: 1 } (unique)
```

### CategoryPricing per Owner/Sport
```javascript
// One document per owner + sport combination
{ owner: ObjectId, sport: 'basketball' }
{ owner: ObjectId, sport: 'football' }
```

---

## 🎨 UI Color Scheme (Dark Theme)

| Element | Color Code |
|---------|------------|
| Background | `#0a1929` |
| Cards/Sections | `#10293d` |
| Input Fields | `#17364d` |
| Borders | `#275372`, `#1e3a52` |
| Primary Blue | `#1976d2` |
| Text Primary | `#e1f5fe` |
| Text Secondary | `#90a4ae` |
| Success Green | `#4caf50` |
| Error Red | `#ef5350` |
| Booked Purple | `#9c27b0` |
| Reserved Orange | `#ff9800` |

---

## 🚀 Key Implementation Patterns

### 1. Sport-Specific State Isolation
```typescript
// AsyncStorage keys are sport-specific
const storageKey = `categoryPricing_${selectedSport}`;
await AsyncStorage.setItem(storageKey, JSON.stringify(discountConfig));
```

### 2. Mixed Type for Map Keys with Dots
```javascript
// Mongoose Map doesn't support keys like "2.0"
// Solution: Use Schema.Types.Mixed
discounts: { type: mongoose.Schema.Types.Mixed, default: {} }  // ✅
discounts: { type: Map, of: Number }  // ❌ Fails with "2.0" keys
```

### 3. Category Status Detection
```javascript
// Determine if entire category is CLOSED
if (data.totalCount > 0 && data.closedCount === data.totalCount) {
  categoryStatus[cat] = 'closed';
}
```

### 4. Price as Hourly Rate
```javascript
// All slots store HOURLY price regardless of duration
slot.price = 1000;       // Always hourly rate
slot.durationMinutes = 30; // Duration is separate
// For booking: finalPrice = (price * duration) / 60
```

---

## 🔮 Future Considerations

1. **Multi-Owner Support**: Currently CategoryPricing is per-owner, could extend to turf-level
2. **Dynamic Categories**: Hour ranges are configurable in schema but UI uses fixed ranges
3. **Booking Duration Limits**: Currently enforced via BookingPolicy, could integrate with CategoryPricing
4. **Recurring Discounts**: Weekly/monthly discount schedules could be added

---

*Generated: Comprehensive analysis of slot management system*
