# Timezone System Architecture - VERIFIED WORKING ✅

**Date:** February 3, 2026  
**Status:** FULLY FUNCTIONAL - All timezone conversions working correctly  
**Verification:** Tested with basketball (morning) and badminton (evening) - both applied to correct IST times

---

## System Overview

The application uses a **dual-timezone architecture**:

- **User Interface**: IST (Indian Standard Time, UTC+5:30)
- **Database/Backend**: UTC (Coordinated Universal Time)
- **Conversion**: Automatic, transparent to end-user

---

## Architecture Components

### 1. Frontend (React Native)

**Location:** `football-turf-/frontend/utils/slots.ts`

**Function:** `buildTodayRanges(indices: number[])`

**Purpose:** Converts user-selected IST time ranges to UTC time ranges for backend queries

**Logic:**
```typescript
// User selects hour indices: 0-47 (representing 30-min segments)
// Index 12 = 6:00 AM IST
// Index 23 = 11:30 AM IST

// Convert index to IST minutes
const startLocalMinutes = index * 30; // e.g., 12 * 30 = 360 (6:00 AM)

// Convert IST to UTC by SUBTRACTING 330 minutes (5.5 hours)
const startUTCMinutes = startLocalMinutes - 330; // e.g., 360 - 330 = 30 (00:30 UTC)

// Normalize to 0-1439 range (handle day wrapping)
const normalized = ((utcMinutes % 1440) + 1440) % 1440;

// Format as HH:MM string
const hour = Math.floor(normalized / 60);
const min = normalized % 60;
const timeString = `${hour.toString().padStart(2, '0')}:${min.toString().padStart(2, '0')}`;
```

**Example Conversion:**
```
Morning Category (IST 6:00 AM - 12:00 PM):
  Indices: [12, 13, 14, ..., 23]
  IST: 06:00 - 12:00
  UTC: 00:30 - 06:30  ✅
  Sent to backend: { start: "00:30", end: "06:30" }
```

---

### 2. Backend (Node.js/MongoDB)

#### 2.1 Slot Generation

**Location:** `football-turf-/backend/controllers/slotGenerationHelper.js`

**Purpose:** Generates slots with UTC timestamps

**Logic:**
```javascript
// Create slot starting at specific UTC hour
const start = new Date(dayClone);
start.setUTCHours(hour, minute, 0, 0);  // Sets UTC time directly

// Example: 
// setUTCHours(0, 30) → 2026-02-03T00:30:00.000Z
// This represents 6:00 AM IST
```

**Stored in MongoDB:**
```javascript
{
  startTime: ISODate("2026-02-03T00:30:00.000Z"),  // UTC timestamp
  endTime: ISODate("2026-02-03T01:00:00.000Z"),    // UTC timestamp
  // ...other fields
}
```

#### 2.2 Slot Querying/Updating

**Location:** `football-turf-/backend/controllers/slotController.js`

**Function:** `syncSlotsFromRules()`

**Purpose:** Applies time-based rules to slots

**Logic:**
```javascript
// Receive time range from frontend
const range = { start: "00:30", end: "06:30" };  // UTC time strings

// Parse time components
const [startHour, startMin] = range.start.split(':').map(Number);  // [0, 30]
const [endHour, endMin] = range.end.split(':').map(Number);        // [6, 30]

// Convert to UTC Date objects
const rangeStart = new Date(dateStart);
rangeStart.setUTCHours(startHour, startMin, 0, 0);  // 2026-02-03T00:30:00.000Z

const rangeEnd = new Date(dateStart);
rangeEnd.setUTCHours(endHour, endMin, 0, 0);        // 2026-02-03T06:30:00.000Z

// Query MongoDB for overlapping slots
const query = {
  startTime: { $lt: rangeEnd },    // Slot starts before range ends
  endTime: { $gt: rangeStart }     // Slot ends after range starts
};

// Update matching slots
await Slot.updateMany(query, { $set: { status: 'closed' } });
```

---

## Complete Flow Example: Morning Category

### User Action:
1. User in India selects "Morning" category
2. Expected behavior: Close slots from 6:00 AM to 12:00 PM IST

### Frontend Processing:
```typescript
// Category definition (IST hour indices)
const morningIndices = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];

// buildTodayRanges converts to UTC
IST:  06:00 - 12:00
      ↓ (subtract 330 minutes)
UTC:  00:30 - 06:30

// Sent to backend
{
  time_ranges: [{ start: "00:30", end: "06:30" }]
}
```

### Backend Processing:
```javascript
// Received from frontend
range.start = "00:30"  // UTC time string
range.end = "06:30"    // UTC time string

// Convert to Date objects
rangeStart = new Date("2026-02-03T00:30:00.000Z")  // UTC timestamp
rangeEnd = new Date("2026-02-03T06:30:00.000Z")    // UTC timestamp

// Query slots
Slot.updateMany({
  startTime: { $gte: rangeStart, $lt: rangeEnd },
  // Other filters...
}, {
  $set: { status: 'closed' }
})

// Matches slots:
// - 00:30 UTC = 06:00 IST ✓
// - 01:00 UTC = 06:30 IST ✓
// - 02:00 UTC = 07:30 IST ✓
// ...
// - 06:00 UTC = 11:30 IST ✓
```

### Database Result:
```javascript
// Slots stored with UTC timestamps
{
  _id: ObjectId("..."),
  startTime: ISODate("2026-02-03T00:30:00.000Z"),  // = 6:00 AM IST
  endTime: ISODate("2026-02-03T01:00:00.000Z"),    // = 6:30 AM IST
  status: "closed",  // ✅ Correctly closed
  // ...
}
```

---

## Verification Results

### Test Date: 2026-02-03

#### Basketball - Morning Category (6 AM - 12 PM IST)
| UTC Time | IST Time | Status | Result |
|----------|----------|--------|--------|
| 00:30    | 06:00    | CLOSED | ✅ Correct |
| 01:00    | 06:30    | CLOSED | ✅ Correct |
| 02:00    | 07:30    | CLOSED | ✅ Correct |
| 03:00    | 08:30    | CLOSED | ✅ Correct |
| 04:00    | 09:30    | CLOSED | ✅ Correct |
| 05:00    | 10:30    | CLOSED | ✅ Correct |
| 06:00    | 11:30    | CLOSED | ✅ Correct |

#### Badminton - Evening Category (6 PM - 11:30 PM IST)
| UTC Time | IST Time | Status | Result |
|----------|----------|--------|--------|
| 12:30    | 18:00    | CLOSED | ✅ Correct |
| 13:00    | 18:30    | CLOSED | ✅ Correct |
| 14:00    | 19:30    | CLOSED | ✅ Correct |
| 15:00    | 20:30    | CLOSED | ✅ Correct |
| 16:00    | 21:30    | CLOSED | ✅ Correct |
| 17:00    | 22:30    | CLOSED | ✅ Correct |
| 18:00    | 23:30    | CLOSED | ✅ Correct |

**Conclusion:** All time conversions working perfectly! ✅

---

## Category Time Mappings

| Category | IST Hours | Hour Indices | UTC Hours |
|----------|-----------|--------------|-----------|
| **Offpeak** | 01:00 - 05:30 | 2-11 | 19:30 (prev) - 00:00 |
| **Morning** | 06:00 - 11:30 | 12-23 | 00:30 - 06:00 |
| **Afternoon** | 12:00 - 17:30 | 24-35 | 06:30 - 12:00 |
| **Evening** | 18:00 - 23:59 | 36-47, 0-1 | 12:30 - 18:29 |

---

## Why This Architecture?

### Advantages:
1. **Database Consistency**: All timestamps stored in UTC (MongoDB best practice)
2. **Timezone Independence**: Backend logic works regardless of server location
3. **Query Efficiency**: Simple range queries on UTC timestamps
4. **Future-Proof**: Easy to add multi-timezone support for other regions

### Design Decisions:
- **UTC Storage**: Prevents ambiguity during DST transitions
- **IST Display**: Users always see times in local timezone
- **Client-Side Conversion**: Frontend handles IST↔UTC conversion
- **Server-Side UTC**: Backend only works with UTC, simpler logic

---

## Common Pitfalls (AVOIDED)

### ❌ WRONG: Using Local Time Strings
```javascript
// DON'T DO THIS - ambiguous timezone
startTime: "06:00"  // Is this UTC? IST? Server timezone?
```

### ✅ CORRECT: Using UTC Timestamps
```javascript
// ALWAYS use UTC Date objects
startTime: ISODate("2026-02-03T00:30:00.000Z")  // Unambiguous UTC
```

### ❌ WRONG: Using new Date().getTimezoneOffset()
```javascript
// DON'T DO THIS - depends on browser/server timezone
const offset = new Date().getTimezoneOffset();
```

### ✅ CORRECT: Hardcoded IST Offset
```javascript
// ALWAYS use fixed IST offset
const istOffsetMinutes = -330;  // IST = UTC+5:30
```

---

## Testing Commands

### Verify Timezone Conversions:
```bash
cd backend
node scripts/verify_timezone_system.js
```

### Check Closed Slots:
```bash
node -e "const mongoose = require('mongoose'); const Slot = require('./models/Slot'); mongoose.connect('mongodb://127.0.0.1:27017/football-turf-db').then(async () => { const slots = await Slot.find({ status: 'closed' }).sort({ startTime: 1 }); slots.forEach(s => { const ist = new Date(s.startTime.getTime() + 330*60000); console.log(\`UTC: \${s.startTime.toISOString().substr(11,5)} = IST: \${ist.toISOString().substr(11,5)}\`); }); await mongoose.disconnect(); });"
```

---

## Maintenance Notes

### When Adding New Timezones:
1. Add new offset constant (e.g., `const estOffsetMinutes = 300`)
2. Create timezone selector in UI
3. Pass timezone to `buildTodayRanges()`
4. Backend remains unchanged (always uses UTC)

### When Modifying Categories:
1. Update category definitions in frontend
2. Adjust hour indices arrays
3. Conversion logic remains unchanged
4. Test with verification script

### When Debugging:
1. Always check both UTC and IST times
2. Use verification script to see actual database values
3. Check console logs for IST→UTC conversion
4. Verify backend queries match expected UTC ranges

---

## References

- **MongoDB Date Handling**: https://www.mongodb.com/docs/manual/reference/method/Date/
- **JavaScript Date API**: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Date
- **IST Offset**: UTC+05:30 (330 minutes)
- **Slot Generation**: `backend/controllers/slotGenerationHelper.js`
- **Timezone Conversion**: `frontend/utils/slots.ts`
- **Rule Syncing**: `backend/controllers/slotController.js` → `syncSlotsFromRules()`
