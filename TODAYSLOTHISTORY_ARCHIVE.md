# TodaySlotHistory Archive System

## Overview
Automatic archiving system that moves old slots to `TodaySlotHistory` collection to keep the main `Slot` collection clean and performant.

## Features

### 1. Automatic Archiving
- **Trigger**: Runs automatically when generating new slots
- **Target**: Slots with dates older than today
- **Status Filter**: Only archives `available` and `closed` slots (protects booked/pending)
- **Non-blocking**: Runs in background using `setImmediate()` - won't delay slot generation

### 2. Manual Archiving
**Endpoint**: `POST /owner/slots/archive-old`

**Request**:
```json
{
  "beforeDate": "2026-01-28" // Optional, defaults to today
}
```

**Response**:
```json
{
  "success": true,
  "archived": 5,
  "deleted": 2329,
  "beforeDate": "2026-01-29T00:00:00.000Z",
  "message": "Archived 2329 slots into 5 history records"
}
```

### 3. View History
**Endpoint**: `GET /owner/slots/history`

**Query Parameters**:
- `startDate` (optional): Filter from this date
- `endDate` (optional): Filter to this date  
- `sport` (optional): Filter by sport type

**Response**:
```json
{
  "success": true,
  "count": 5,
  "history": [
    {
      "_id": "...",
      "owner": "...",
      "date": "2026-01-26T00:00:00.000Z",
      "sportType": "golf",
      "slotCount": 274,
      "archived_at": "2026-01-29T22:00:00.000Z"
    }
  ]
}
```

## Database Schema

### TodaySlotHistory Model
```javascript
{
  owner: ObjectId,           // Owner reference
  turf: ObjectId,            // Turf reference
  date: Date,                // The specific date (2026-01-26, etc.)
  sportType: String,         // basketball, golf, football, etc.
  rules: [Mixed],            // Archived rules from that day
  slotCount: Number,         // How many slots were generated
  archived_at: Date,         // When archived (default: now)
  created_at: Date           // When history record created
}
```

### Indexes
- `{ owner: 1, date: 1 }` - Efficient owner+date queries
- `{ archived_at: 1 }` - Cleanup queries
- **TTL Index**: `{ archived_at: 1 }` expires after 15 days (auto-delete old history)

## How It Works

### Auto-Archive Flow (during slot generation)
1. **Check**: Count old slots before today
2. **Group**: Group by date and sport type
3. **Archive**: Create `TodaySlotHistory` records
4. **Delete**: Remove archived slots from `Slot` collection
5. **Log**: Console output for monitoring

### Example Auto-Archive Output
```
🗂️ Found 2329 old slots to archive
✅ Auto-archived 2329 old slots
```

## Testing

### Check Archive Status
```bash
# View current state
GET /owner/slots/history

# Check old slots count
db.slots.countDocuments({ date: { $lt: new Date() } })
```

### Manual Archive Test
```bash
# Archive all old slots
POST /owner/slots/archive-old
{
  "beforeDate": "2026-01-29"
}
```

### Verify Results
```bash
# Check history records
GET /owner/slots/history

# Confirm slots deleted
db.slots.countDocuments({ date: { $lt: new Date() } })
# Should be 0 or very low
```

## Benefits

1. **Performance**: Keep main `Slot` collection small and fast
2. **History**: Preserve data for analytics/reporting
3. **Automatic**: No manual intervention needed
4. **Safe**: Only archives past dates, never current/future
5. **Grouped**: Organized by date and sport for easy analysis
6. **Self-Cleaning**: TTL index auto-deletes after 15 days

## Integration Points

### Modified Files
1. **`models/TodaySlotHistory.js`**: Model definition (already existed)
2. **`controllers/slotController.js`**: 
   - Auto-archive in `generateSlots()` 
   - `archiveOldSlots()` manual endpoint
   - `getSlotHistory()` view endpoint
3. **`routes/owner.js`**: Added `/slots/archive-old` and `/slots/history` routes

### No Breaking Changes
- Existing functionality unchanged
- Archive runs in background (non-blocking)
- Errors are logged but don't break slot generation
- All existing tests pass

## Monitoring

### Console Logs
```
🗂️ Found X old slots to archive    // Archive starting
✅ Auto-archived X old slots         // Archive complete
⚠️ Auto-archive error (non-critical) // Archive failed (non-blocking)
```

### Database Queries
```javascript
// Check current slots
db.slots.countDocuments({ date: { $gte: new Date() } })

// Check old slots
db.slots.countDocuments({ date: { $lt: new Date() } })

// Check history
db.todayslothistories.countDocuments({})
```

## Future Enhancements

1. **Analytics Dashboard**: Show historical slot usage by sport/date
2. **Export**: Download history as CSV/Excel
3. **Custom Retention**: Configure TTL per owner
4. **Booking Stats**: Include booking success rate in history
5. **Restore**: Ability to restore archived slots

## Support

For issues or questions:
1. Check console logs for error messages
2. Verify `TodaySlotHistory` model exists
3. Ensure MongoDB connection is active
4. Test manual archive first before relying on auto-archive
