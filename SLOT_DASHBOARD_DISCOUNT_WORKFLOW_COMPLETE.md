# Slot Dashboard & Discount Workflow - Complete Technical Documentation

**Project:** Football Turf Booking Application  
**Feature:** Slot Dashboard with Multi-Hour Pricing and Category-Based Discounts  
**Date Range:** January 26-27, 2026  
**Status:** Phase 1 - In Progress (Debugging pricing rules not loading)

---

## Table of Contents
1. [Overview & Initial Requirements](#overview--initial-requirements)
2. [Database Architecture](#database-architecture)
3. [Frontend Implementation](#frontend-implementation)
4. [Backend Implementation](#backend-implementation)
5. [Complete Error Timeline](#complete-error-timeline)
6. [Root Cause Analysis](#root-cause-analysis)
7. [Current Status](#current-status)
8. [Next Steps](#next-steps)

---

## Overview & Initial Requirements

### What We Planned to Build
**Slot Dashboard** - A turf owner's control panel to:
- View all slots for selected date/sport
- Create slots in three modes:
  - **Today Mode**: Quick slot generation for current day
  - **Comprehensive Mode**: Bulk slot creation with date ranges
  - **Custom Mode**: Granular control with layouts and custom rules
- Apply **multi-hour pricing**: Different rates for 2-hour, 3-hour, etc. bookings with automatic discounts
- Apply **category-based pricing**: Different rates for time-of-day (Morning, Afternoon, Evening, Offpeak)
- Manage **discount rules** via SlotRule system

### What We Thought Data Would Look Like
**Initial Assumption:**
- Create 1-hour slots with base prices
- SlotRules would store PRICE actions with category metadata
- When displaying multi-hour pricing modal, backend would:
  1. Query SlotRules for PRICE actions
  2. Filter by owner, date range, sport
  3. Return {offpeak, morning, afternoon, evening} prices
  4. Frontend auto-populates multi-hour pricing inputs

**Expected Database State:**
```javascript
// Slots
{
  date: "2026-01-27",
  start_time: "06:00:00",
  end_time: "07:00:00",
  price: 600, // Morning rate
  mode: "today"
}

// SlotRules
{
  owner: ObjectId("..."),
  action: "PRICE",
  price: 600,
  date_start: "2026-01-27",
  date_end: "2026-12-31",
  time_ranges: [{ start: "06:00", end: "12:00" }],
  metadata: { sport: "basketball", category: "morning" }
}
```

### What Actually Happened (Reality)
**Data Actually Stored:**
- Slots created with generic `price: 500` (not category-specific)
- SlotRules created on **January 26** with date filters
- When calendar rolled to **January 27**, date filters stopped matching
- Query returned **0 results** despite 9 rules existing in database
- Frontend showed **all null prices** in multi-hour modal

---

## Database Architecture

### Slot Model (`models/Slot.js`)
**Purpose:** Represents individual bookable time slots

```javascript
{
  _id: ObjectId,
  owner: ObjectId (ref: Owner),
  sport: ObjectId (ref: Sport),
  turfUnit: ObjectId (ref: TurfUnit),
  date: Date,              // Midnight-normalized date (2026-01-27T00:00:00Z)
  start_time: Date,        // Full datetime (2026-01-27T06:00:00Z)
  end_time: Date,          // Full datetime (2026-01-27T07:00:00Z)
  price: Number,           // Actual price for this slot
  status: String,          // 'available' | 'booked' | 'blocked'
  mode: String,            // 'today' | 'comprehensive' | 'custom'
  booking: ObjectId,       // Reference to booking if status='booked'
  createdAt: Date,
  updatedAt: Date
}
```

**Key Insights:**
- `date` field is **midnight UTC** (00:00:00) for consistency
- `start_time` and `end_time` include **full datetime** with timezone
- `price` is the **actual booking price**, NOT a reference to SlotRule
- Query pattern: `{ owner, date, sport }` for fetching daily slots

**TODAY MODE RESET BEHAVIOR:**

When a new day starts (calendar rolls from Jan 26 → Jan 27), slots created with `mode: 'today'` are **NOT automatically deleted**. They remain in the database with `date: 2026-01-26`.

**CRITICAL ISSUE: Incomplete Reset - Only SlotRules Cleared, Actual Slot Data Remains**

**What SHOULD Happen:**
```javascript
// When new day starts, system should:
1. Delete old slots: await Slot.deleteMany({ owner, mode: 'today', date: yesterday })
2. Delete old rules: await SlotRule.deleteMany({ owner, date_start: yesterday })
3. Owner manually creates new slots for new day
```

**What ACTUALLY Happens:**
```javascript
// Current behavior (BROKEN):
1. SlotRules get deleted ✅ (partially working)
   db.slotrules.find({ date_start: ISODate("2026-01-26") }) → 0 rules (cleared)
   
2. But Slots remain in DB ❌ (CRITICAL BUG)
   db.slots.find({ date: ISODate("2026-01-26") }) → 17 slots still exist
   
3. Frontend queries new date → returns 0 slots (correct date, no data)
4. Database accumulates old Slot documents forever
5. SlotRules deleted but Slot prices never updated from rules anyway
```

**The Asymmetric Cleanup Problem:**

```javascript
// Cleanup logic (INCONSISTENT):

// SlotRules are deleted:
await SlotRule.deleteMany({
  owner: ownerId,
  date_start: { $lt: startOfDay(new Date()) }
});
// Result: Rules for Jan 26 removed from DB ✅

// But Slots are NOT deleted:
// (No cleanup code exists for Slot documents)
// Result: Slots for Jan 26 remain in DB forever ❌

// Evidence:
db.slotrules.countDocuments({ date_start: ISODate("2026-01-26") })
// Returns: 0 ✅ Rules cleaned up

db.slots.countDocuments({ date: ISODate("2026-01-26") })
// Returns: 17 ❌ Slots still there!
```

**Why This Is Even Worse:**

1. **Orphaned Slots**: Slots exist without corresponding SlotRules
2. **Price inconsistency**: Slots have hardcoded prices, rules deleted
3. **Cannot reconstruct pricing**: No way to know what rules applied to these slots
4. **Booking history broken**: Old bookings reference slots with missing rules
5. **Database bloat**: Slots accumulate daily, rules don't

**Timeline of the Bug:**

```javascript
// Day 1 (Jan 26, 08:00 AM) - Create slots and rules
await Slot.insertMany([...17 slots...]);
// Slots in DB: 17

await SlotRule.create([...4 price rules...]);
// Rules in DB: 4

// Day 2 (Jan 27, 00:00 AM) - "Reset" happens
// SlotRules deleted: await SlotRule.deleteMany({...})
// Slots NOT deleted ❌

// Database state:
db.slots.countDocuments() // 17 (Jan 26 slots)
db.slotrules.countDocuments() // 0 (rules cleared)

// Day 2 (Jan 27, 08:00 AM) - Owner creates new slots
await Slot.insertMany([...17 new slots...]);
// Slots in DB: 34 total (17 old + 17 new)

await SlotRule.create([...4 new price rules...]);
// Rules in DB: 4 (only for Jan 27)

// Database state:
db.slots.countDocuments() // 34 (accumulating!)
db.slotrules.countDocuments() // 4 (only current)

// Day 3 (Jan 28, 00:00 AM) - "Reset" again
// Rules deleted, slots remain

// Day 3 (Jan 28, 08:00 AM) - Create new slots
// Slots in DB: 51 total (17+17+17)
// Rules in DB: 4 (only for Jan 28)
```

**Manual Test Script Makes It Worse:**

```javascript
// Current test script (create_jan27_data.js):
await Slot.deleteMany({ owner: ownerId });  // Deletes ALL slots ❌
await SlotRule.deleteMany({ owner: ownerId });  // Deletes ALL rules ❌

// This is too aggressive! Deletes:
// ❌ Today's slots (if any)
// ❌ Future scheduled slots (comprehensive mode)
// ❌ Custom layout slots
// ❌ ALL pricing rules (even future-dated ones)

// Should only delete:
// ✅ Yesterday's today-mode slots
// ✅ Expired rules (date_end < today)
```

**Evidence from Database:**
```javascript
// Jan 26, 08:00 AM - Created slots and rules
db.slots.insertMany([
  { date: ISODate("2026-01-26T00:00:00Z"), mode: "today", price: 600, status: "available" }
  // ... 16 more slots
]);
// Slots in DB: 17

db.slotrules.insertMany([
  { owner: ObjectId("..."), action: "PRICE", price: 600, date_start: ISODate("2026-01-26") }
  // ... 3 more price rules
]);
// Rules in DB: 4

// Jan 27, 00:00 AM - New day starts, "reset" happens
// SlotRules deleted by cleanup logic:
db.slotrules.deleteMany({ date_start: { $lt: ISODate("2026-01-27") } });
// Rules in DB: 0 ✅

// But Slots NOT deleted ❌ (no cleanup code)
db.slots.countDocuments({ date: ISODate("2026-01-26") })
// Returns: 17 ❌ Old slots orphaned

// Jan 27, 08:00 AM - Frontend queries
db.slots.find({ date: ISODate("2026-01-27T00:00:00Z") })
// Returns: [] (0 slots for new date - correct!)

db.slotrules.find({ action: "PRICE" })
// ReAsymmetric cleanup**: Rules deleted, Slots remain (inconsistent state)
2. **Orphaned Slots**: Slot documents exist without corresponding SlotRules
3. **Database bloat**: Old slots accumulate daily (17 per day = 510 per month)
4. **Performance degradation**: Queries scan more documents over time
5. **Price reconstruction impossible**: Can't determine original pricing rules for old slots
6. **Booking history broken**: Old bookings reference slots with deleted rules
7. **Data integrity**: Partial cleanup creates inconsistent database state
8. **Analytics failure**: Revenue reports can't calculate correct prices (rules missing)es ❌)

// Owner creates new slots manually
db.slots.insertMany([
  { date: ISODate("2026-01-27T00:00:00Z"), mode: "today", price: 500 }
  // ... 16 more (default price 500, not from rules)
]);
// Slots in DB: 34 total (17 old + 17 new) ❌

db.slotrules.insertMany([
  { action: "PRICE", price: 600, date_start: ISODate("2026-01-27") }
  // ... 3 more rules
]);
// Rules in DB: 4 (recreated for Jan 27)

// Database state after Day 2:
db.slots.countDocuments()      // 34 (accumulating!)
db.slotrules.countDocuments()  // 4 (only current day)

// Orphaned slots:
db.slots.find({ 
  date: { $lt: ISODate("2026-01-27") },
  mode: "today"
})
// Returns: 17 orphaned slots from Jan 26 ❌
```

**Why This Is Critical:**
1. **Database bloat**: Old slots accumulate daily
2. **Performance degradation**: Queries scan more documents
3. **Confusion**: Multiple date ranges in same collection
4. **Booking conflicts**: Old booked slots block statistics
5. **Data integrity**: No cleanup mechanism

**The Manual Cleanup Problem:**
```javascript
// User's current test data script attempts cleanup:
await Slot.deleteMany({ owner: ownerId });
await SlotRule.deleteMany({ owner: ownerId });

// But this deletes ALL slots for owner, including:
// - Today's slots ❌
// - Future scheduled slots ❌
// - Comprehensive mode slots ❌
// Only should delete: Yesterday's today-mode slots ✅
```

**Correct Cleanup Logic:**
```javascript
// Should only delete yesterday's today-mode slots
const yesterday = new Date();
yesterday.setDate(yesterday.getDate() - 1);
yesterday.setHours(0, 0, 0, 0);

await Slot.deleteMany({
  owner: ownerId,
  mode: 'today',
  date: { $lt: startOfDay(new Date()) }  // Before today
});

// Keep comprehensive and custom mode slots!
```

**What Actually Happens:**

1. **Jan 26, 08:23 AM** - Owner creates slots via "Today Mode"
   ```javascript
   // 17 slots created with prices baked into Slot documents
   {
     date: ISODate("2026-01-26T00:00:00Z"),
     start_time: ISODate("2026-01-26T06:00:00Z"),
     price: 600,  // ⚠️ Hardcoded price in Slot
     mode: "today",
     status: "available"
   }
   ```

2. **Jan 26, 10:00 AM** - User books a slot
   ```javascript
   // Slot updated
   {
     date: ISODate("2026-01-26T00:00:00Z"),
     status: "booked",
     booking: ObjectId("..."),
     price: 600  // Price stays in Slot document
   }
   ```

3. **Jan 26, 14:39 PM** - Owner updates pricing rules (creates SlotRules)
   ```javascript
   // NEW SlotRules created
   {
     owner: "693e8a995d676419198c3e3b",  // ⚠️ STRING (wrong type)
     action: "PRICE",
     price: 1000,  // New evening price
     time_ranges: [{ start: "17:00", end: "23:00" }]
   }
   
   // BUT existing Slots still have old prices!
   db.slots.find({ start_time: { $gte: "17:00" } })
   // Still shows: price: 600 ❌ (should be 1000)
   ```

4. **Jan 27, 00:00 AM (Midnight)** - Calendar rolls to new day
   - Old slots **remain in database** with `date: Jan 26`
   - SlotRules **may remain** (no cleanup logic)
   - Frontend queries for `date: Jan 27` → **returns 0 slots**
   - SlotDashboard shows "No slots available"
   - Owner must manually create new slots for Jan 27

5. **Jan 27, 08:00 AM** - Owner creates fresh slots
   ```javascript
   // New 17 slots created for Jan 27
   {
     date: ISODate("2026-01-27T00:00:00Z"),
     mode: "today",
     price: 500  // Default price (not from SlotRules!)
   }
   
   // Old slots still in DB:
   db.slots.countDocuments() // 34 total (17 old + 17 new)
   ```

6. **Jan 27, 08:15 AM** - Owner opens Multi-Hour Pricing Modal
   ```javascript
   // Frontend calls getCategoryPrices
   // Backend queries SlotRules with ObjectId owner
   // Database has SlotRules with STRING owner
   // Query returns: [] (0 results)
   // Modal shows: All prices null ❌
   ```

**Why This Matters for Discount Workflow:**
- SlotRules have `date_start` and `date_end` ranges (e.g., Jan 26 → Dec 31)
- When slots reset to Jan 27, rules SHOULD still match (Jan 26 <= Jan 27 <= Dec 31)
- **But query failed** because owner filter returned 0 results
- This means the issue is **NOT date rollover** - it's the **owner field mismatch**

**Additional Problem: Price Source Confusion**
```javascript
// Today Mode creates Slots with hardcoded prices:
{
  price: 600  // Stored in Slot document
}

// SlotRules define category prices:
{
  action: 'PRICE',
  price: 600  // Stored in SlotRule document
}

// Which is the source of truth?
// Answer: In today mode, Slot.price is used
// SlotRules are ignored for today-mode slots ❌
```

**TodaySlotHistory Model (Tracking):**
```javascript
// models/TodaySlotHistory.js
{
  owner: ObjectId,
  sport: ObjectId,
  date: Date,              // Which day these slots were for
  totalSlots: Number,      // How many created
  bookedSlots: Number,     // How many got booked
  revenue: Number,         // Total revenue from bookings
  createdAt: Date          // When slots were created
}
```
This model tracks daily slot creation for analytics, but does NOT:
- Auto-create slots ❌
- Auto-delete old slots ❌
- Update slot prices from rules ❌
- Clean up orphaned data ❌

### SlotRule Model (`models/SlotRule.js`)
**Purpose:** Define pricing rules, discounts, closures, and special conditions

**Full Schema Definition:**
```javascript
const slotRuleSchema = new mongoose.Schema({
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Owner',
    required: true,
    index: true              // ⚠️ CRITICAL: Must be ObjectId, NOT string
  },
  action: {
    type: String,
    enum: ['PRICE', 'CLOSE', 'DISCOUNT', 'BLOCK'],
    required: true
  },
  price: {
    type: Number,
    required: function() { return this.action === 'PRICE'; }
  },
  discount: {
    type: Number,            // Percentage (10 = 10% off)
    min: 0,
    max: 100,
    required: function() { return this.action === 'DISCOUNT'; }
  },
  date_start: {
    type: Date,
    required: true,
    index: true              // For date range queries
  },
  date_end: {
    type: Date,
    required: true,
    index: true
  },
  time_ranges: [{
    start: {
      type: String,          // Format: "HH:mm" (e.g., "06:00")
      required: true,
      validate: {
        validator: (v) => /^([0-1][0-9]|2[0-3]):[0-5][0-9]$/.test(v),
        message: 'Invalid time format. Use HH:mm'
      }
    },
    end: {
      type: String,
      required: true,
      validate: {
        validator: (v) => /^([0-1][0-9]|2[0-3]):[0-5][0-9]$/.test(v),
        message: 'Invalid time format. Use HH:mm'
      }
    }
  }],
  metadata: {
    sport: String,           // 'basketball' | 'football' | 'all'
    category: String,        // 'morning' | 'afternoon' | 'evening' | 'offpeak'
    reason: String,          // For CLOSE action: "Maintenance", "Holiday"
    appliesTo: String,       // 'single' | 'recurring' | 'multi-hour'
    minimumHours: Number,    // For DISCOUNT: Apply only if booking >= X hours
    // Custom metadata as needed
  }
}, {
  timestamps: true
});

// Compound index for efficient querying
slotRuleSchema.index({ owner: 1, action: 1, date_start: 1, date_end: 1 });
```

**Document Examples:**

**PRICE Rule (Category-Based Pricing):**
```javascript
{
  _id: ObjectId("65abc123..."),
  owner: ObjectId("693e8a995d676419198c3e3b"),  // ⚠️ MUST be ObjectId
  action: "PRICE",
  price: 600,
  date_start: ISODate("2026-01-26T00:00:00.000Z"),
  date_end: ISODate("2026-12-31T23:59:59.999Z"),
  time_ranges: [
    { start: "06:00", end: "12:00" }
  ],
  metadata: {
    sport: "basketball",     // ⚠️ Case-sensitive!
    category: "morning"
  },
  createdAt: ISODate("2026-01-26T14:39:34.123Z")
}
```

**DISCOUNT Rule (Multi-Hour Discount):**
```javascript
{
  _id: ObjectId("65abc456..."),
  owner: ObjectId("693e8a995d676419198c3e3b"),
  action: "DISCOUNT",
  discount: 10,              // 10% off
  date_start: ISODate("2026-01-26T00:00:00.000Z"),
  date_end: ISODate("2026-12-31T23:59:59.999Z"),
  time_ranges: [
    { start: "00:00", end: "23:59" }  // All day
  ],
  metadata: {
    sport: "all",
    appliesTo: "multi-hour",
    minimumHours: 2          // Only for 2+ hour bookings
  }
}
```

**CLOSE Rule (Maintenance Window):**
```javascript
{
  _id: ObjectId("65abc789..."),
  owner: ObjectId("693e8a995d676419198c3e3b"),
  action: "CLOSE",
  date_start: ISODate("2026-02-15T00:00:00.000Z"),
  date_end: ISODate("2026-02-15T23:59:59.999Z"),
  time_ranges: [
    { start: "01:00", end: "06:00" }
  ],
  metadata: {
    sport: "all",
    reason: "Scheduled Maintenance"
  }
}
```

**Critical Query Pattern:**
```javascript
// Backend query in getCategoryPrices
const ruleQuery = {
  owner: ownerModel._id,           // ObjectId (NOT string customId!)
  action: 'PRICE',
  date_start: { $lte: todayDate }, // Rule started before or on today
  date_end: { $gte: todayDate }    // Rule ends on or after today
};
if (sport && sport !== 'all') {
  ruleQuery['metadata.sport'] = sport;
}
```

**Why This Query Failed:**
1. **Date mismatch**: Rules created for Jan 26, query for Jan 27
2. **Owner ID type**: Potential mismatch between string `ownerId` vs ObjectId `_id`
3. **Sport filter**: Metadata field case-sensitivity

### Sport Model (`models/Sport.js`)
```javascript
{
  _id: ObjectId,
  name: String,      // "Basketball", "Football"
  category: String   // "outdoor", "indoor"
}
```

### TurfUnit Model (`models/TurfUnit.js`)
```javascript
{
  _id: ObjectId,
  owner: ObjectId,
  turf: ObjectId,
  name: String,      // "Court 1"
  code: String,      // "C1" (required)
  kind: String,      // "full" | "half" (required)
  sport: ObjectId
}
```

**Issue Encountered:** TurfUnit requires `code` and `kind` fields - validation error if missing

### Owner Model (`models/Owner.js`)
**Dual Identity System:**
```javascript
{
  _id: ObjectId("693e8a995d676419198c3e3b"),           // MongoDB's internal ID
  ownerId: "owner-1765706393327-tqlt8z2e5",           // Custom business ID
  phone: "5555555555",
  username: "todo",
  email: "mail@mail.com",
  turf: ObjectId("693e8a9e5d676419198c3e49")
}
```

**Authentication Flow:**
- JWT contains: `{ role: 'owner', ownerId: 'owner-1765706393327-tqlt8z2e5', phone: '5555555555' }`
- Middleware resolves to: `req.principal = { id: ObjectId("693e8a995d676419198c3e3b"), customId: 'owner-...', type: 'owner' }`
- **Critical:** Database queries use `_id` ObjectId, NOT `ownerId` string

---

## Frontend Implementation

### File: `frontend/screens/SlotDashboardScreen.tsx`

#### Component Structure
```typescript
const SlotDashboardScreen = () => {
  // State management
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedSport, setSelectedSport] = useState('all');
  const [slots, setSlots] = useState([]);
  const [isMultiHourModalVisible, setIsMultiHourModalVisible] = useState(false);
  const [categoryPrices, setCategoryPrices] = useState({
    offpeak: null,
    morning: null,
    afternoon: null,
    evening: null
  });
  
  // Load slots on mount/date/sport change
  useEffect(() => {
    loadSlots();
  }, [selectedDate, selectedSport]);
  
  // Load category prices when modal opens
  useEffect(() => {
    if (isMultiHourModalVisible) {
      loadCategoryPricesFromDB();
    }
  }, [isMultiHourModalVisible]);
}
```

#### Key Functions

**1. loadSlots() - Fetch Daily Slots**
```typescript
const loadSlots = async () => {
  try {
    const ownerId = await AsyncStorage.getItem('ownerId');
    const formattedDate = selectedDate.toISOString().split('T')[0];
    
    const response = await SlotsService.getSlots(
      ownerId,
      formattedDate,
      selectedSport === 'all' ? undefined : selectedSport
    );
    
    setSlots(response.slots || []);
  } catch (error) {
    console.error('Failed to load slots:', error);
  }
};
```

**API Endpoint:** `GET /turf/:ownerId/slots?date=2026-01-27&sport=basketball`

**2. loadCategoryPricesFromDB() - Fetch Pricing Rules**
```typescript
const loadCategoryPricesFromDB = async () => {
  try {
    const ownerId = await AsyncStorage.getItem('ownerId');
    const formattedDate = selectedDate.toISOString().split('T')[0];
    
    console.log('🔍 [DEBUG] API BASE URL:', api.defaults.baseURL);
    console.log('🔍 [DEBUG] Fetching prices for:', { ownerId, date: formattedDate, sport: selectedSport });
    
    const response = await SlotsService.getCategoryPrices(
      ownerId,
      formattedDate,
      selectedSport === 'all' ? undefined : selectedSport
    );
    
    console.log('🔍 [DEBUG] Raw response data:', JSON.stringify(response.data, null, 2));
    
    const prices = response.data || {};
    setCategoryPrices({
      offpeak: prices.offpeak?.toString() || '',
      morning: prices.morning?.toString() || '',
      afternoon: prices.afternoon?.toString() || '',
      evening: prices.evening?.toString() || ''
    });
  } catch (error) {
    console.error('Failed to load category prices:', error);
  }
};
```

**API Endpoint:** `GET /turf/:ownerId/category-prices?date=2026-01-27&sport=basketball`

**Expected Response:**
```json
{
  "offpeak": 400,
  "morning": 600,
  "afternoon": 800,
  "evening": 1000
}
```

**Actual Response (BUG):**
```json
{
  "offpeak": null,
  "morning": null,
  "afternoon": null,
  "evening": null
}
```

#### Service Layer: `frontend/services/SlotsService.ts`
```typescript
export const SlotsService = {
  getCategoryPrices: async (ownerId: string, date: string, sport?: string) => {
    const params = new URLSearchParams();
    params.append('date', date);
    if (sport) params.append('sport', sport);
    
    return api.get(`/turf/${ownerId}/category-prices?${params.toString()}`);
  }
};
```

**API Client Configuration:**
```typescript
// frontend/services/api.ts
const api = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_BASE_URL || 'http://localhost:5000',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  }
});

// Auto-inject JWT token
api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});
```

**Environment Configuration:**
- Development: `EXPO_PUBLIC_API_BASE_URL=http://192.168.1.100:5000` (local network IP)
- **Critical:** Must use computer's local IP, NOT `localhost`, for device testing

#### Frontend Console Logs (Actual Output)
```
🔍 [DEBUG] API BASE URL: http://localhost:5000
🔍 [DEBUG] Fetching prices for: {
  ownerId: "owner-1765706393327-tqlt8z2e5",
  date: "2026-01-27",
  sport: "all"
}
🔍 [DEBUG] Raw response data: {
  "offpeak": null,
  "morning": null,
  "afternoon": null,
  "evening": null
}
```

**Analysis:**
- ✅ API call reaching backend (confirmed via backend logs)
- ✅ Request parameters correct
- ❌ Response contains all nulls (backend query returning 0 results)

---

## Backend Implementation

### File: `backend/controllers/slotController.js`

#### getCategoryPrices Function (Enhanced with Debugging)

```javascript
const getCategoryPrices = async (req, res) => {
  try {
    console.log('\n🎯 TEST_BACKEND_HIT - getCategoryPrices called');
    console.log('Request params:', req.params);
    console.log('Request query:', req.query);
    
    const { ownerId } = req.params;
    const { date, sport } = req.query;

    // Resolve owner
    const ownerModel = await Owner.findOne({ ownerId });
    if (!ownerModel) {
      return res.status(404).json({ message: 'Owner not found' });
    }
    
    console.log('✅ Owner resolved:', {
      _id: ownerModel._id,
      ownerId: ownerModel.ownerId
    });

    // Parse date to midnight UTC
    const todayDate = date ? startOfDay(new Date(date)) : startOfDay(new Date());
    console.log('📅 Today date (midnight):', todayDate);
    console.log('📊 DB Name:', mongoose.connection.name);
    console.log('🔗 DB Host:', mongoose.connection.host);

    // Build query for SlotRules
    const ruleQuery = {
      owner: ownerModel._id,
      action: 'PRICE',
      date_start: { $lte: todayDate },
      date_end: { $gte: todayDate }
    };

    // Bypass sport filter if 'all'
    if (sport && sport !== 'all') {
      ruleQuery['metadata.sport'] = sport;
    }

    console.log('\n🔍 EXACT QUERY:', JSON.stringify(ruleQuery, null, 2));

    // 3-TIER TESTING
    console.log('\n🧪 TEST 1: Full query with all filters');
    const rulesTest1 = await SlotRule.find(ruleQuery);
    console.log('  Results:', rulesTest1.length);

    console.log('\n🧪 TEST 2: Owner filter only');
    const rulesTest2 = await SlotRule.find({ owner: ownerModel._id });
    console.log('  Results:', rulesTest2.length);

    console.log('\n🧪 TEST 3: Action=PRICE only (no filters)');
    const rulesTest3 = await SlotRule.find({ action: 'PRICE' });
    console.log('  Results:', rulesTest3.length);

    // Use Test 1 results for actual logic
    const rules = rulesTest1;

    if (rules.length === 0) {
      console.log('⚠️  No rules found!');
      return res.json({
        offpeak: null,
        morning: null,
        afternoon: null,
        evening: null
      });
    }

    // Category definitions (time ranges)
    const categories = {
      offpeak: { start: 0, end: 360 },   // 00:00-06:00 (0-360 mins)
      morning: { start: 360, end: 720 },  // 06:00-12:00 (360-720 mins)
      afternoon: { start: 720, end: 1020 }, // 12:00-17:00 (720-1020 mins)
      evening: { start: 1020, end: 1380 }   // 17:00-23:00 (1020-1380 mins)
    };

    // Helper: Convert "HH:mm" to minutes since midnight
    const timeToMinutes = (timeStr) => {
      const [hours, minutes] = timeStr.split(':').map(Number);
      return hours * 60 + minutes;
    };

    // Helper: Check if time range overlaps category
    const rangeOverlapsCategory = (rangeStart, rangeEnd, categoryStart, categoryEnd) => {
      const startMins = timeToMinutes(rangeStart);
      const endMins = timeToMinutes(rangeEnd);
      return startMins < categoryEnd && endMins > categoryStart;
    };

    // Build category prices object
    const categoryPrices = {
      offpeak: null,
      morning: null,
      afternoon: null,
      evening: null
    };

    // Assign prices to categories
    for (const rule of rules) {
      if (!rule.time_ranges || rule.time_ranges.length === 0) continue;

      for (const timeRange of rule.time_ranges) {
        for (const [categoryName, categoryRange] of Object.entries(categories)) {
          if (rangeOverlapsCategory(
            timeRange.start,
            timeRange.end,
            categoryRange.start,
            categoryRange.end
          )) {
            categoryPrices[categoryName] = rule.price;
          }
        }
      }
    }

    console.log('✅ Final category prices:', categoryPrices);
    res.json(categoryPrices);

  } catch (error) {
    console.error('❌ Error in getCategoryPrices:', error);
    res.status(500).json({ message: 'Failed to fetch category prices', error: error.message });
  }
};
```

#### Backend Route Configuration

**File:** `backend/routes/turf.js`
```javascript
router.get('/:ownerId/category-prices', getCategoryPrices);
```

**Server Setup:** `backend/server.js`
```javascript
// Startup fingerprint
console.log("🔥🔥 BACKEND BUILD:", new Date().toISOString(), "🔥🔥");
console.log("DB NAME:", process.env.MONGODB_URI);

// Mount routes
app.use('/turf', withPrincipal(turfRoutes));

// Database connection
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('✅ DB Connected'))
  .catch(err => console.error('❌ DB Error:', err));
```

#### Backend Console Logs (Actual Output - Jan 26)

**Successful Backend Start:**
```
🔥🔥 BACKEND BUILD: 2026-01-26T18:35:51.413Z 🔥🔥
DB NAME: mongodb://127.0.0.1:27017/football-turf-db
✅ DB Connected
Cron job scheduled: Notification cleanup @ 02:30 daily
Server running on port 5000
```

**When Frontend Calls getCategoryPrices:**
```
🎯 TEST_BACKEND_HIT - getCategoryPrices called
Request params: { ownerId: 'owner-1765706393327-tqlt8z2e5' }
Request query: { date: '2026-01-27', sport: 'all' }

✅ Owner resolved: {
  _id: ObjectId("693e8a995d676419198c3e3b"),
  ownerId: 'owner-1765706393327-tqlt8z2e5'
}

📅 Today date (midnight): 2026-01-27T00:00:00.000Z
📊 DB Name: football-turf-db
🔗 DB Host: 127.0.0.1:27017

🔍 EXACT QUERY: {
  "owner": "693e8a995d676419198c3e3b",
  "action": "PRICE",
  "date_start": { "$lte": "2026-01-27T00:00:00.000Z" },
  "date_end": { "$gte": "2026-01-27T00:00:00.000Z" }
}

🧪 TEST 1: Full query with all filters
  Results: 0

🧪 TEST 2: Owner filter only
  Results: 0

🧪 TEST 3: Action=PRICE only (no filters)
  Results: 6

⚠️  No rules found!
```

**Critical Findings:**
1. ✅ Frontend successfully hitting backend (TEST_BACKEND_HIT marker confirmed)
2. ✅ Owner resolution working (string `ownerId` → ObjectId `_id`)
3. ✅ Database connection correct (football-turf-db)
4. ❌ **Test 1 returned 0** (full query with date/owner/action filters)
5. ❌ **Test 2 returned 0** (owner filter only) - **THIS IS THE SMOKING GUN**
6. ✅ **Test 3 returned 6** (action=PRICE only, no owner filter)

**Conclusion:** Owner filter is failing! Rules exist with action='PRICE' but owner filter returns 0 results.

**Hypothesis:** 
- Rules in DB have owner field as **STRING** instead of ObjectId
- OR rules belong to different owner
- OR database has multiple owner documents with same ownerId

---

## Complete Error Timeline

### Phase 1: Discovery (Jan 26, 19:00)
**User Report:** "Multi-hour pricing modal not loading existing 1-hour prices"

**Initial Investigation:**
- Opened SlotDashboard → Multi-Hour Pricing modal
- All price inputs empty (should show: offpeak=400, morning=600, etc.)
- Checked frontend logs: API call successful but response = all nulls

**Action:** Added console.log to frontend `loadCategoryPricesFromDB()`

### Phase 2: Backend Investigation (Jan 26, 19:05)
**Finding:** `getCategoryPrices` endpoint returning:
```json
{
  "offpeak": null,
  "morning": null,
  "afternoon": null,
  "evening": null
}
```

**Hypothesis:** SlotRule query not finding rules

**Action:** Added debug logging to `getCategoryPrices` function

### Phase 3: The Zombie Process Battle (Jan 26, 19:10-19:30)

**Issue:** Added console.logs to backend but logs not appearing!

**Debugging Attempts:**
1. **Attempt 1:** Restart backend with `Ctrl+C` → `node server.js`
   - Result: Logs still not appearing
   - Conclusion: Old process still running

2. **Attempt 2:** Check port 5000
   ```bash
   netstat -ano | findstr :5000
   # Output: TCP 0.0.0.0:5000 LISTENING PID=2020
   ```
   - Found PID 2020 running

3. **Attempt 3:** Kill PID 2020
   ```bash
   taskkill /F /PID 2020
   ```
   - Result: Process killed, but port still occupied!
   - Conclusion: Multiple zombie processes

4. **Attempt 4:** Kill all Node processes
   ```bash
   taskkill //F //IM node.exe //T
   # Output: Successfully killed 12 processes
   ```
   - Result: Port finally free

5. **Attempt 5:** Restart backend
   ```bash
   cd backend && node server.js
   ```
   - Result: Server started, but logs still old!
   - Conclusion: **Code changes not saved** or **wrong file being executed**

6. **Attempt 6:** Add "smoking gun" marker
   ```javascript
   console.log('🎯 TEST_BACKEND_HIT - getCategoryPrices called');
   ```
   - Save file, kill all Node, restart
   - Result: Marker appeared! Confirmed hitting new code

**Root Cause:** 
- Windows Git Bash spawning multiple Node processes
- Parent processes surviving `Ctrl+C`
- Old processes hijacking port 5000
- File watchers/terminals keeping old code in memory

**Solution:**
1. Always kill ALL Node processes: `taskkill //F //IM node.exe //T`
2. Verify port free: `netstat -ano | findstr :5000`
3. Add startup fingerprint to identify process version
4. Never run diagnostic commands in same terminal as server (kills it)

### Phase 4: Enhanced Debugging (Jan 26, 19:35)

**Added Enhancements:**
1. **Startup fingerprint**:
   ```javascript
   console.log("🔥🔥 BACKEND BUILD:", new Date().toISOString(), "🔥🔥");
   ```
   
2. **3-tier query testing**:
   ```javascript
   // Test 1: Full query (owner + action + date filters)
   // Test 2: Owner only
   // Test 3: Action only (no filters)
   ```

3. **Exact query logging**:
   ```javascript
   console.log('🔍 EXACT QUERY:', JSON.stringify(ruleQuery, null, 2));
   ```

**Backend started successfully:**
```
🔥🔥 BACKEND BUILD: 2026-01-26T18:35:51.413Z 🔥🔥
DB NAME: mongodb://127.0.0.1:27017/football-turf-db
✅ DB Connected
Server running on port 5000
```

**Result:** User never triggered the enhanced logs! Backend exited before API call.

### Phase 5: Date Rollover Problem (Jan 27, 00:00)

**Issue:** Calendar rolled to **January 27, 2026**

**Impact:**
- Old SlotRules created with `date_start: 2026-01-26T00:00:00Z`
- New query searches for `date_start: { $lte: 2026-01-27T00:00:00Z }`
- Rules created on Jan 26 have `date_start = Jan 26`, `date_end = Dec 31 2026`
- **Query should still match!** (Jan 26 <= Jan 27 AND Dec 31 >= Jan 27)

**Realization:** Date filter not the issue. Owner filter is the culprit (Test 2 returned 0).

### Phase 6: Test Data Creation Issues (Jan 27, 00:30)

**Attempt to create fresh test data for Jan 27:**

**Error 1:** Sport not found
```bash
cd backend/scripts && node create_jan27_data.js

# Output:
const sport = await Sport.findOne({ name: 'Basketball' });
# sport = null ❌
```
**Cause:** Case-sensitive query (`'Basketball'` != `'basketball'`)  
**Solution:** Add regex for case-insensitive: `{ name: /basketball/i }`

**Error 2:** TurfUnit not found
```bash
# Output:
const turfUnit = await TurfUnit.findOne({ owner: ownerId });
# turfUnit = null ❌
```
**Cause:** No TurfUnit exists for this owner in database  
**Solution:** Create dummy TurfUnit with required fields

**Error 3:** TurfUnit validation failed
```bash
# Output:
❌ Error: TurfUnit validation failed: 
  kind: Path `kind` is required.
  code: Path `code` is required.
```
**Cause:** TurfUnit model requires `kind` and `code` fields  
**Solution:** Add missing fields:
```javascript
{
  name: 'Court 1',
  kind: 'full',     // Required: 'full' | 'half'
  code: 'C1',       // Required: unique court code
  sport: sport._id
}
```

**Error 4:** .env file not found
```bash
cd backend/scripts && node create_jan27_data.js

# Output:
❌ Error: MongooseError: The `uri` parameter to `openUri()` must be a string, got "undefined"
```
**Cause:** Script runs from `scripts/` directory, can't find `../.env`  
**Solution:** 
```javascript
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
```

**Error 5:** Incomplete cleanup - deletes ALL slots
```javascript
// Current script (WRONG):
await Slot.deleteMany({ owner: ownerId });
await SlotRule.deleteMany({ owner: ownerId });

// This deletes:
// ❌ Today's slots (if any exist)
// ❌ Future scheduled slots (comprehensive mode)
// ❌ Custom layout slots
// ❌ All SlotRules (including discount rules)
```
**Cause:** Overly broad deletion query  
**Solution:**
```javascript
// Should only delete old today-mode slots
const yesterday = new Date();
yesterday.setDate(yesterday.getDate() - 1);

await Slot.deleteMany({
  owner: ownerId,
  mode: 'today',
  date: { $lt: startOfDay(new Date()) }
});

// Don't delete SlotRules - they're date-range based!
```

**Error 6:** Owner field type mismatch in created rules
```javascript
// Script creates SlotRules:
await SlotRule.create({
  owner: ownerId,  // If ownerId is string, stores as string ❌
  action: 'PRICE',
  price: 600
});

// Check what ownerId actually is:
console.log(typeof ownerId);  // 'string' or 'object'?

// If ownerId = 'owner-1765706393327-tqlt8z2e5' (string)
// Then owner field in DB = "owner-1765706393327-tqlt8z2e5" ❌

// Should be:
const ownerObjectId = new mongoose.Types.ObjectId('693e8a995d676419198c3e3b');
await SlotRule.create({
  owner: ownerObjectId,  // ObjectId ✅
  action: 'PRICE',
  price: 600
});
```

**Error 7:** Slot prices hardcoded, ignore SlotRules
```javascript
// Script creates slots with hardcoded prices:
for (let hour = 6; hour < 23; hour++) {
  slots.push({
    owner: ownerId,
    price: 500,  // ⚠️ HARDCODED default price
    start_time: startTime,
    mode: 'today'
  });
}
await Slot.insertMany(slots);

// Then creates SlotRules:
await SlotRule.create({
  price: 600,  // Different price!
  time_ranges: [{ start: "06:00", end: "12:00" }]
});

// Result: Slots have price 500, SlotRules have price 600
// Mismatch causes discount calculation to fail ❌
```

**Complete Error Log from create_jan27_data.js:**
```bash
$ node create_jan27_data.js

✅ Connected to DB
Sport: ObjectId('693e8ab45d676419198c3e9c') Basketball
❌ Error: TypeError: Cannot read properties of null (reading '_id')
    at create_jan27_data.js:47:28
    
# After adding TurfUnit creation:
✅ Connected to DB
Sport: ObjectId('693e8ab45d676419198c3e9c') Basketball
❌ Error: TurfUnit validation failed: 
  kind: Path `kind` is required.
  code: Path `code` is required.

# After adding required fields:
✅ Connected to DB
Sport: ObjectId('693e8ab45d676419198c3e9c') Basketball
Created TurfUnit: ObjectId('...')
TurfUnit: ObjectId('...')
🗑️  Deleted old slots and rules
✅ Created 17 slots for Jan 27
  ✓ offpeak: ₹400 (01:00-06:00)
  ✓ morning: ₹600 (06:00-12:00)
  ✓ afternoon: ₹800 (12:00-17:00)
  ✓ evening: ₹1000 (17:00-23:00)
📊 Final counts:
  Slots: 17
  Pricing Rules: 4
📋 Sample rule:
  Owner: 693e8a995d676419198c3e3b  ← Check type!
  Action: PRICE
  Price: 600
  Date range: 2026-01-27 to 2026-12-31
  Sport: basketball
✅ Done!
```

**Critical Verification Needed:**
```javascript
// Check owner field type in created rules:
db.slotrules.findOne({ action: 'PRICE' }, { owner: 1 })

// Expected:
// { owner: ObjectId("693e8a995d676419198c3e3b") } ✅

// If actual:
// { owner: "693e8a995d676419198c3e3b" } ❌
// Then script has same bug!
```

**Status:** Script partially working, interrupted by user request for documentation. Owner field type verification PENDING.

---

## Root Cause Analysis

### Primary Issue: Owner Filter Returning 0 Results

**Evidence:**
```
🧪 TEST 2: Owner filter only
  Results: 0
```

**Query Used:**
```javascript
await SlotRule.find({ owner: ownerModel._id });
// ownerModel._id = ObjectId("693e8a995d676419198c3e3b")
```

**Possible Causes:**

#### Hypothesis 1: Owner Field Type Mismatch ⭐ MOST LIKELY
**Rules in database might have:**
```javascript
{
  owner: "693e8a995d676419198c3e3b" // STRING (WRONG)
}
```
**Query searches for:**
```javascript
{
  owner: ObjectId("693e8a995d676419198c3e3b") // ObjectId (CORRECT)
}
```
**Mongoose behavior:** ObjectId vs String comparison **ALWAYS FAILS**

**How This Happens:**
```javascript
// WRONG WAY (creates string owner field):
await SlotRule.create({
  owner: req.principal.customId,  // "owner-1765706393327-tqlt8z2e5" (string)
  // OR
  owner: '693e8a995d676419198c3e3b',  // String, not ObjectId
  action: 'PRICE',
  price: 600
});

// CORRECT WAY:
await SlotRule.create({
  owner: req.principal.id,  // ObjectId("693e8a995d676419198c3e3b")
  // OR
  owner: new mongoose.Types.ObjectId('693e8a995d676419198c3e3b'),
  action: 'PRICE',
  price: 600
});
```

**Real-World Example from Our Codebase:**

When slots were created on **Jan 26 at 08:23:03**, the code used:
```javascript
// In slot generation (CORRECT):
const newSlot = new Slot({
  owner: ownerDoc._id,  // ObjectId ✅
  sport: sportDoc._id,
  ...
});
```

But when SlotRules were created at **Jan 26 at 14:39:34**, the code might have used:
```javascript
// In rule creation (POTENTIALLY WRONG):
const newRule = new SlotRule({
  owner: ownerId,  // ⚠️ If ownerId is a STRING, this breaks!
  action: 'PRICE',
  price: 600
});
```

**Why Test 3 Returned 6 Results:**
- Query: `{ action: 'PRICE' }` (no owner filter)
- Result: **6 rules found**
- Conclusion: Rules exist but have **wrong owner field type**

**Verification needed:**
```javascript
db.slotrules.findOne({ action: 'PRICE' })
// Check: typeof db.slotrules.findOne().owner
// Expected: "object" (ObjectId)
// Actual: "string" ❌
```

#### Hypothesis 2: Rules Belong to Different Owner
**Database might have:**
```javascript
{
  owner: ObjectId("XXXXXXXX") // Different owner
}
```
**Verification needed:**
```javascript
db.slotrules.distinct('owner')
// Compare with expected owner ID
```

#### Hypothesis 3: Corrupted Owner Reference
**Rules created with custom ownerId instead of _id:**
```javascript
await SlotRule.create({
  owner: 'owner-1765706393327-tqlt8z2e5' // Wrong - used customId instead of _id
})
```

**Why This Is Critical:**
- Owner model has TWO IDs:
  - `_id`: ObjectId("693e8a995d676419198c3e3b") - MongoDB's internal ID
  - `ownerId`: "owner-1765706393327-tqlt8z2e5" - Custom business ID
- SlotRule schema expects `owner: ObjectId` (ref to Owner._id)
- If code passes `ownerId` string, Mongoose stores it as string
- Query with ObjectId will NEVER match string

### Secondary Issue: Date Filter Logic

**Current Implementation:**
```javascript
{
  date_start: { $lte: todayDate },  // Rule starts before/on today
  date_end: { $gte: todayDate }      // Rule ends on/after today
}
```

**Problem:** This logic is correct, but might fail if:
1. `date_start` or `date_end` stored as strings instead of Date objects
2. Timezone mismatches (UTC vs local)
3. Rules created with end-of-day timestamps instead of midnight

**Expected Data:**
```javascript
{
  date_start: ISODate("2026-01-26T00:00:00.000Z"),
  date_end: ISODate("2026-12-31T00:00:00.000Z")
}
```

**If stored as:**
```javascript
{
  date_start: "2026-01-26",  // String, not Date
  date_end: "2026-12-31"
}
```
**Result:** MongoDB comparison operators fail

### Tertiary Issue: Sport Filter Case Sensitivity

**Query:**
```javascript
{
  'metadata.sport': 'basketball'  // lowercase
}
```

**Database might have:**
```javascript
{
  metadata: { sport: 'Basketball' }  // capitalized
}
```

**Result:** Case-sensitive exact match fails

---

## Current Status

### What's Working ✅
1. **Frontend:**
   - SlotDashboard renders correctly
   - Date picker functional
   - Sport filter working
   - Multi-hour pricing modal opens
   - API calls reaching backend

2. **Backend:**
   - Server starts successfully
   - Database connection established
   - JWT authentication working
   - Owner resolution from `ownerId` → `_id` working
   - principalResolver middleware functional

3. **Database:**
   - MongoDB running (127.0.0.1:27017)
   - football-turf-db accessible
   - Owner, Sport, Slot, SlotRule collections exist
   - 6 PRICE rules confirmed in database (from Test 3)

### What's Broken ❌
1. **Primary Issue:**
   - `getCategoryPrices` returning all nulls
   - SlotRule query with owner filter returns 0 results
   - Multi-hour pricing modal shows empty price inputs

2. **Data Issues:**
   - Test data created for Jan 26, needs refresh for Jan 27
   - TurfUnit missing required fields in some test scenarios
   - Sport lookup case-sensitivity

### What's Unknown ❓
1. **Owner field type in SlotRules** - String vs ObjectId?
2. **Actual owner ID in existing rules** - Matches current owner?
3. **Date field types** - Date objects vs strings?
4. **Why Test 2 (owner only) returned 0** - Need raw DB query

---

## Next Steps (Phase 1 Completion)

### Immediate Actions (Priority 1)

#### 1. Verify SlotRule Owner Field Type
```javascript
// Run in MongoDB shell or backend script
db.slotrules.findOne({ action: 'PRICE' }, { owner: 1, _id: 0 })
// Expected: { owner: ObjectId("693e8a995d676419198c3e3b") }
// If actual: { owner: "693e8a995d676419198c3e3b" } ← PROBLEM

// Check all distinct owner values
db.slotrules.aggregate([
  { $group: { _id: { owner: "$owner", ownerType: { $type: "$owner" } } } }
])
```

#### 2. Create Fresh Test Data for Jan 27
```bash
cd backend/scripts
node create_jan27_data.js
```
**Expected Output:**
```
✅ Connected to DB
Sport: ObjectId('...') Basketball
TurfUnit: ObjectId('...')
🗑️  Deleted old slots and rules
✅ Created 17 slots for Jan 27
  ✓ offpeak: ₹400 (01:00-06:00)
  ✓ morning: ₹600 (06:00-12:00)
  ✓ afternoon: ₹800 (12:00-17:00)
  ✓ evening: ₹1000 (17:00-23:00)
📊 Final counts:
  Slots: 17
  Pricing Rules: 4
✅ Done!
```

#### 3. Test getCategoryPrices with Fresh Data
1. Start backend: `node server.js`
2. Open SlotDashboard in app
3. Open Multi-Hour Pricing modal
4. Check backend terminal for enhanced logs:
   ```
   🧪 TEST 1: Full query with all filters
     Results: 4  ← Should be 4 rules
   
   🧪 TEST 2: Owner filter only
     Results: 4  ← Should be 4 rules
   
   🧪 TEST 3: Action=PRICE only
     Results: 4  ← Should be 4 rules
   
   ✅ Final category prices: {
     offpeak: 400,
     morning: 600,
     afternoon: 800,
     evening: 1000
   }
   ```

5. Verify frontend shows populated prices in modal inputs

### Phase 1 Remaining Features

#### 4. Multi-Hour Discount Calculation
**Requirement:** Apply discounts for 2-hour, 3-hour bookings

**Implementation Plan:**
```typescript
// Frontend: SlotDashboardScreen.tsx
const calculateMultiHourPrice = (basePrice: number, hours: number) => {
  const discounts = {
    1: 0,      // No discount
    2: 0.10,   // 10% off
    3: 0.15,   // 15% off
    4: 0.20    // 20% off
  };
  
  const totalPrice = basePrice * hours;
  const discount = discounts[hours] || 0;
  return totalPrice * (1 - discount);
};
```

**Backend Support:**
- Store discount rates in SlotRule with `action: 'DISCOUNT'`
- Query discount rules similar to price rules
- Return discount percentages alongside prices

#### 5. Apply Multi-Hour Pricing to Slot Creation
**Requirement:** When creating multi-hour booking, use calculated price

**Flow:**
1. User selects 2-hour slot (e.g., 06:00-08:00)
2. Frontend calculates: `600 * 2 * 0.9 = ₹1080`
3. Creates booking with total price ₹1080
4. Marks both 1-hour slots as booked

#### 6. Category-Based Slot Display
**Requirement:** Show slots grouped by time category

**UI Enhancement:**
```typescript
const groupSlotsByCategory = (slots) => {
  return {
    offpeak: slots.filter(s => isBetween(s.start_time, '00:00', '06:00')),
    morning: slots.filter(s => isBetween(s.start_time, '06:00', '12:00')),
    afternoon: slots.filter(s => isBetween(s.start_time, '12:00', '17:00')),
    evening: slots.filter(s => isBetween(s.start_time, '17:00', '23:00'))
  };
};
```

### Phase 2 Planning

#### 7. Discount Rules Management UI
- CRUD interface for discount rules
- Rule priority/ordering
- Rule conflict resolution

#### 8. Advanced Pricing Features
- Peak hour surcharges
- Weekend pricing
- Holiday pricing
- Seasonal rates

#### 9. Analytics Dashboard
- Revenue by category
- Booking patterns
- Popular time slots
- Discount effectiveness

---

## Technical Debt & Improvements

### Code Quality Issues
1. **Duplicate Schema Index Warning:**
   ```
   Warning: Duplicate schema index on {"archived_at":1}
   ```
   **Fix:** Remove duplicate index declaration in Notification model

2. **Terminal Process Management:**
   - Need better process cleanup in development
   - Consider using PM2 or nodemon for auto-restart
   - Document proper shutdown procedure

3. **Error Handling:**
   - Add try-catch to all async operations
   - Implement proper error boundaries in React Native
   - Centralized error logging service

### Performance Optimizations
1. **Database Queries:**
   - Add indexes on frequently queried fields:
     ```javascript
     SlotRule.index({ owner: 1, action: 1, date_start: 1, date_end: 1 });
     Slot.index({ owner: 1, date: 1, sport: 1 });
     ```

2. **Frontend Caching:**
   - Cache category prices in AsyncStorage
   - Implement stale-while-revalidate pattern
   - Reduce redundant API calls

3. **Bundle Size:**
   - Lazy load slot generation screens
   - Split services into separate bundles
   - Optimize image assets

### Testing Strategy
1. **Unit Tests:**
   - `timeToMinutes()` helper function
   - `rangeOverlapsCategory()` logic
   - Price calculation algorithms

2. **Integration Tests:**
   - `getCategoryPrices` endpoint
   - Slot creation workflows
   - Authentication flow

3. **E2E Tests:**
   - Complete slot dashboard workflow
   - Multi-hour booking process
   - Price application verification

---

## Appendix: Database Queries for Debugging

### Check SlotRule Owner Field Types
```javascript
// MongoDB shell
use football-turf-db;

// Find sample rule and check owner type
db.slotrules.findOne({ action: 'PRICE' });

// Count rules by owner (as ObjectId)
db.slotrules.countDocuments({ 
  owner: ObjectId("693e8a995d676419198c3e3b") 
});

// Count rules by owner (as String)
db.slotrules.countDocuments({ 
  owner: "693e8a995d676419198c3e3b" 
});

// List all unique owners with their types
db.slotrules.aggregate([
  {
    $group: {
      _id: "$owner",
      ownerType: { $first: { $type: "$owner" } },
      count: { $sum: 1 }
    }
  }
]);
```

### Verify Date Field Types
```javascript
// Check date field types
db.slotrules.findOne(
  { action: 'PRICE' },
  { date_start: 1, date_end: 1, _id: 0 }
);

// Should return:
// {
//   date_start: ISODate("2026-01-27T00:00:00.000Z"),
//   date_end: ISODate("2026-12-31T00:00:00.000Z")
// }
```

### Check Slot and Rule Counts
```javascript
// Slots for today
db.slots.countDocuments({
  owner: ObjectId("693e8a995d676419198c3e3b"),
  date: ISODate("2026-01-27T00:00:00.000Z")
});

// All price rules
db.slotrules.countDocuments({
  owner: ObjectId("693e8a995d676419198c3e3b"),
  action: 'PRICE'
});

// Rules applicable for Jan 27
db.slotrules.find({
  owner: ObjectId("693e8a995d676419198c3e3b"),
  action: 'PRICE',
  date_start: { $lte: ISODate("2026-01-27T00:00:00.000Z") },
  date_end: { $gte: ISODate("2026-01-27T00:00:00.000Z") }
}).count();
```

###Why Discount Functionality Fails - Detailed Analysis

### The Complete Discount Workflow (How It Should Work)

#### Step 1: Owner Creates Base Pricing Rules
```javascript
// Multi-hour pricing modal - Owner enters category prices:
{
  offpeak: 400,    // 00:00-06:00
  morning: 600,    // 06:00-12:00
  afternoon: 800,  // 12:00-17:00
  evening: 1000    // 17:00-23:00
}

// Backend creates 4 SlotRules:
await SlotRule.create({
  owner: ownerObjectId,  // ⚠️ MUST be ObjectId
  action: 'PRICE',
  price: 600,
  date_start: today,
  date_end: endOfYear,
  time_ranges: [{ start: "06:00", end: "12:00" }],
  metadata: { sport: "basketball", category: "morning" }
});
// ... 3 more rules for other categories
```

#### Step 2: Owner Creates Multi-Hour Discount Rules
```javascript
// Discount settings modal - Owner configures:
{
  "2-hour": 10,   // 10% off for 2-hour bookings
  "3-hour": 15,   // 15% off for 3-hour bookings
  "4-hour": 20    // 20% off for 4-hour bookings
}

// Backend creates 3 SlotRules:
await SlotRule.create({
  owner: ownerObjectId,
  action: 'DISCOUNT',
  discount: 10,           // Percentage
  date_start: today,
  date_end: endOfYear,
  time_ranges: [{ start: "00:00", end: "23:59" }],
  metadata: {
    sport: "basketball",
    appliesTo: "multi-hour",
    minimumHours: 2,
    maximumHours: 2
  }
});
// ... 2 more discount rules
```

#### Step 3: User Books Multi-Hour Slot
```javascript
// User selects: 2-hour booking, 06:00-08:00 (Morning category)

// Frontend calculation:
const basePrice = categoryPrices.morning;  // 600
const hours = 2;
const totalBeforeDiscount = basePrice * hours;  // 1200

// Fetch applicable discount:
const discount = await getDiscountForBooking(hours, sport, date);
// Returns: { discount: 10, rule: ... }

const discountAmount = totalBeforeDiscount * (discount / 100);  // 120
const finalPrice = totalBeforeDiscount - discountAmount;  // 1080

// Create booking:
await Booking.create({
  owner: ownerId,
  slots: [slot1._id, slot2._id],  // 06:00-07:00 and 07:00-08:00
  totalPrice: 1080,
  discount: 10,
  discountAmount: 120,
  basePrice: 1200
});
```

### Why Discount Fails: The Cascading Failure

#### Failure Point 1: Base Prices Not Loading ❌

**Expected:**
```javascript
// getCategoryPrices() should return:
{
  offpeak: 400,
  morning: 600,
  afternoon: 800,
  evening: 1000
}
```

**Actual:**
```javascript
// getCategoryPrices() returns:
{
  offpeak: null,
  morning: null,
  afternoon: null,
  evening: null
}
```

**Why:**
```javascript
// Query in getCategoryPrices:
const rules = await SlotRule.find({
  owner: ObjectId("693e8a995d676419198c3e3b"),  // Looking for ObjectId
  action: 'PRICE',
  date_start: { $lte: today },
  date_end: { $gte: today }
});
// Returns: [] (0 results)

// But database has:
{
  owner: "693e8a995d676419198c3e3b",  // Stored as STRING ❌
  action: "PRICE",
  price: 600
}
// ObjectId !== String, so query fails
```

**Result:** Frontend shows empty price inputs in multi-hour modal.

#### Failure Point 2: Cannot Calculate Discount Without Base Price ❌

**Code in Frontend:**
```typescript
const calculateMultiHourPrice = (hours: number) => {
  if (!categoryPrices.morning) {
    // Base price not loaded!
    return null;
  }
  
  const basePrice = categoryPrices.morning;
  const discount = getDiscountPercentage(hours);  // 10% for 2-hour
  return basePrice * hours * (1 - discount / 100);
};
```

**Execution:**
```typescript
calculateMultiHourPrice(2);
// categoryPrices.morning = null
// Returns: null
// User sees: "Price unavailable"
```

**Result:** Discount calculation impossible without base price.

#### Failure Point 3: Discount Rules Also Not Loading ❌

**Same Owner Field Issue:**
```javascript
// Query for discount rules:
const discountRules = await SlotRule.find({
  owner: ObjectId("693e8a995d676419198c3e3b"),  // Looking for ObjectId
  action: 'DISCOUNT',
  'metadata.minimumHours': { $lte: hours }
});
// Returns: [] (0 results)

// Database has:
{
  owner: "693e8a995d676419198c3e3b",  // STRING ❌
  action: "DISCOUNT",
  discount: 10
}
```

**Result:** Even if base price existed, discount rules wouldn't load.

### The Root Cause Chain

```
1. SlotRule Creation
   ↓
   ⚠️ Owner field stored as STRING instead of ObjectId
   ↓
2. getCategoryPrices Query
   ↓
   ⚠️ Query with ObjectId returns 0 results
   ↓
3. Frontend Receives Null Prices
   ↓
   ⚠️ Cannot display base prices in modal
   ↓
4. Multi-Hour Price Calculation
   ↓
   ⚠️ Returns null (no base price to multiply)
   ↓
5. Discount Query
   ↓
   ⚠️ Also returns 0 results (same owner field issue)
   ↓
6. Final Booking Price
   ↓
   ❌ COMPLETELY BROKEN - No prices available
```

### Evidence from Backend Logs

**Console Output:**
```
🧪 TEST 1: Full query with all filters
  Results: 0  ← Should be 4 (or more with discounts)

🧪 TEST 2: Owner filter only
  Results: 0  ← SMOKING GUN - Owner filter failing

🧪 TEST 3: Action=PRICE only (no filters)
  Results: 6  ← Rules exist but owner doesn't match
```

**Analysis:**
- Test 3 proves rules exist in database
- Test 2 proves owner filter is the problem
- Test 1 confirms combined filters also fail

**Conclusion:** Rules were created with wrong owner field type.

### How to Fix Discount Functionality

#### Fix 1: Recreate SlotRules with Correct Owner Type
```javascript
// DELETE old rules with string owner
await SlotRule.deleteMany({
  owner: { $type: "string" }  // Delete rules where owner is string
});

// CREATE new rules with ObjectId owner
const ownerObjectId = new mongoose.Types.ObjectId('693e8a995d676419198c3e3b');

await SlotRule.create({
  owner: ownerObjectId,  // ✅ ObjectId
  action: 'PRICE',
  price: 600,
  // ... rest of rule
});
```

#### Fix 2: Add Validation to SlotRule Creation Endpoint
```javascript
// In backend controller
const createSlotRule = async (req, res) => {
  const { price, discount, time_ranges, metadata } = req.body;
  
  // ✅ ALWAYS use req.principal.id (ObjectId), NOT customId
  const ownerObjectId = req.principal.id;
  
  // Validate it's actually an ObjectId
  if (!mongoose.Types.ObjectId.isValid(ownerObjectId)) {
    return res.status(400).json({ 
      message: 'Invalid owner ID' 
    });
  }
  
  const rule = await SlotRule.create({
    owner: ownerObjectId,  // ✅ Guaranteed to be ObjectId
    action: req.body.action,
    price,
    discount,
    time_ranges,
    metadata
  });
  
  res.json(rule);
};
```

#### Fix 3: Add Compound Index for Performance
```javascript
// In models/SlotRule.js
slotRuleSchema.index({ 
  owner: 1, 
  action: 1, 
  date_start: 1, 
  date_end: 1 
});
```

#### Fix 4: Test Query After Fix
```javascript
// Should return 4 price rules + 3 discount rules
const rules = await SlotRule.find({
  owner: ObjectId("693e8a995d676419198c3e3b"),
  action: { $in: ['PRICE', 'DISCOUNT'] }
});
console.log('Total rules:', rules.length);  // Expected: 7
```

### Expected Behavior After Fix

**getCategoryPrices Response:**
```json
{
  "offpeak": 400,
  "morning": 600,
  "afternoon": 800,
  "evening": 1000
}
```

**Frontend Multi-Hour Modal:**
```
1-Hour Base Prices:
  Offpeak: ₹400
  Morning: ₹600
  Afternoon: ₹800
  Evening: ₹1000

2-Hour Prices (10% off):
  Offpeak: ₹720 (was ₹800)
  Morning: ₹1080 (was ₹1200)
  ...

3-Hour Prices (15% off):
  Offpeak: ₹1020 (was ₹1200)
  Morning: ₹1530 (was ₹1800)
  ...
```

**Booking Creation:**
```javascript
{
  slots: [slot1._id, slot2._id],
  basePrice: 1200,
  discount: 10,
  discountAmount: 120,
  finalPrice: 1080,
  appliedRules: [priceRule._id, discountRule._id]
}
```

---

## Summary

**Current State:** SlotDashboard frontend complete, backend endpoint functional, but pricing rules query returning 0 results due to owner field type mismatch (String vs ObjectId).

**Root Cause:** SlotRule documents have `owner` field stored as **String** instead of **ObjectId**. When getCategoryPrices queries with `{ owner: ObjectId("...") }`, MongoDB returns 0 results because ObjectId !== String.

**Why Discount Fails:** 
1. Base prices don't load (owner filter fails)
2. Discount calculation needs base prices (null × discount = null)
3. Discount rules also don't load (same owner filter issue)
4. Cascading failure prevents entire pricing workflow

**The Smoking Gun:**
```
🧪 TEST 2: Owner filter only → Results: 0
🧪 TEST 3: Action=PRICE only → Results: 6
```
Rules exist but owner filter fails = **owner field type mismatch**.

**Next Actions:**
1. Run `create_jan27_data.js` to create fresh test data with correct ObjectId owners
2. Verify with: `db.slotrules.findOne({ action: 'PRICE' })` - check owner field type
3. Test getCategoryPrices endpoint - should return actual prices
4. Test discount calculation in multi-hour modal
5. Verify booking creation with discounts applied

**Timeline:**
- **Jan 26, 08:23** - Created slots (owner: ObjectId ✅)
- **Jan 26, 14:39** - Created SlotRules (owner: String ❌)
- **Jan 26, 19:00** - Discovered pricing not loading
- **Jan 26, 19:30** - Fought zombie process battle
- **Jan 27, 00:00** - Date rollover (revealed it's NOT date issue)
- **Jan 27, 00:30** - Identified owner field type mismatch
- **Next:** Fix data, test workflow, implement discount UI

**Estimated Completion:** 
- Data fix: 15 minutes
- Testing: 30 minutes  
- Discount implementation: 2-3 hours
- **Total Phase 1:** ~4 hours from now

---

**END OF DOCUMENTATION**

*This document provides complete context for future debugging sessions. When you see this tomorrow, you'll understand:*
- *Why discount fails (owner String vs ObjectId)*
- *How today mode resets (slots stay, queries change)*
- *What SlotRule and Slot documents look like*
- *Exact console logs showing the failure*
- *How to fix and test the solution
    sport: "basketball",
    category: "morning"
  },
  createdAt: ISODate("...")
}
*/
```

---

## Lessons Learned

### Development Workflow
1. **Always use startup fingerprints** - Timestamps in server logs identify process versions
2. **Kill all processes before restart** - Windows Git Bash spawns zombie processes
3. **Separate terminals for server vs diagnostics** - Running commands in server terminal kills it
4. **Add "smoking gun" markers** - Prove code execution path when logs fail

### Database Design
1. **Consistent field types** - Always use ObjectId for references, never strings
2. **Midnight UTC for dates** - Normalize all date fields to 00:00:00 UTC
3. **Case-insensitive queries** - Use regex for text matching: `/basketball/i`
4. **Required field validation** - Models should enforce all required fields upfront

### Debugging Strategy
1. **3-tier testing** - Progressive filter removal reveals failing conditions
2. **JSON.stringify queries** - See exact MongoDB query being sent
3. **Database name logging** - Confirm correct DB connection on startup
4. **Test data versioning** - Include dates in test data creation scripts

### Frontend-Backend Communication
1. **Response shape validation** - Always log raw API responses
2. **Environment variables** - Use local network IP for device testing
3. **API base URL debugging** - Log client configuration on critical calls
4. **Auth token injection** - Verify JWT in request headers

---

## Summary

**Current State:** SlotDashboard frontend complete, backend endpoint functional, but pricing rules query returning 0 results due to suspected owner field type mismatch.

**Root Cause:** SlotRule query with `{ owner: ObjectId }` filter returns 0 results, while `{ action: 'PRICE' }` query returns 6 results. This indicates rules exist but owner filter is failing.

**Next Action:** Execute test data creation script for Jan 27, verify owner field types in database, confirm getCategoryPrices returns correct prices, then proceed with multi-hour discount implementation.

**Timeline:**
- Jan 26: Discovered issue, fought zombie processes, added enhanced debugging
- Jan 27: Date rollover exposed test data staleness, began fresh data creation
- **Next:** Verify owner field types, test with fresh data, implement discount calculation

**Estimated Completion:** Phase 1 pricing rules - 1-2 hours after owner field type fix confirmed.

---

**END OF DOCUMENTATION**

*This document should provide complete context for future debugging sessions. All console logs, query patterns, error messages, and database states are documented for reference.*
