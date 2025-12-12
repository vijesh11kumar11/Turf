# Booking Policy System - Testing Guide

## Overview
The booking policy system allows owners to configure:
- Min/max booking duration constraints
- Advance booking limits (min lead time, max advance days)
- Cancellation policies (free window, fee percentage)
- Recurring blackouts (daily, weekly, monthly patterns)
- One-time maintenance windows

## Backend Setup

### 1. Start Backend Server
```bash
cd backend
node server.js
```

The new routes are automatically registered:
- `POST /booking/policy` - Create/update policy
- `GET /booking/policy` - Get active policy
- `GET /booking/policies` - List all policies
- `DELETE /booking/policy/:id` - Delete policy

### 2. Test with Postman/cURL

#### Get Auth Token First
```bash
# Login as owner
POST http://localhost:5000/auth/owner/login
{
  "username": "your_username",
  "password": "your_password"
}
```

Save the returned token for subsequent requests.

#### Create Basic Policy
```bash
POST http://localhost:5000/booking/policy
Headers: Authorization: Bearer YOUR_TOKEN
{
  "min_booking_duration": 30,
  "max_booking_duration": 120,
  "min_lead_time": 60,
  "max_advance_booking": 30,
  "cancellation_window": 120,
  "cancellation_fee_percent": 20,
  "status": "ACTIVE"
}
```

Expected response:
```json
{
  "policy": {
    "_id": "...",
    "owner": "...",
    "min_booking_duration": 30,
    "max_booking_duration": 120,
    "status": "ACTIVE",
    ...
  }
}
```

#### Add Recurring Blackout (Weekly Maintenance)
```bash
POST http://localhost:5000/booking/policy
Headers: Authorization: Bearer YOUR_TOKEN
{
  "min_booking_duration": 30,
  "max_booking_duration": 120,
  "recurring_blackouts": [
    {
      "name": "Weekly Maintenance",
      "recurrence": "WEEKLY",
      "days_of_week": 1,
      "time_start": "09:00",
      "time_end": "10:00",
      "effective_from": "2025-01-01",
      "status": "ACTIVE"
    }
  ]
}
```

**Days of week bitmask:**
- Monday = 1 (bit 0)
- Tuesday = 2 (bit 1)
- Wednesday = 4 (bit 2)
- Thursday = 8 (bit 3)
- Friday = 16 (bit 4)
- Saturday = 32 (bit 5)
- Sunday = 64 (bit 6)

Example: Monday + Wednesday = 1 + 4 = 5

#### Add Maintenance Window
```bash
POST http://localhost:5000/booking/policy
Headers: Authorization: Bearer YOUR_TOKEN
{
  "maintenance_windows": [
    {
      "name": "Field Renovation",
      "start_time": "2025-12-15T08:00:00Z",
      "end_time": "2025-12-15T17:00:00Z",
      "reason": "Installing new turf"
    }
  ]
}
```

#### Get Active Policy
```bash
GET http://localhost:5000/booking/policy
Headers: Authorization: Bearer YOUR_TOKEN
```

#### List All Policies
```bash
GET http://localhost:5000/booking/policies
Headers: Authorization: Bearer YOUR_TOKEN
```

## Frontend Setup

### 1. Start Frontend
```bash
cd frontend
npx expo start
```

### 2. Add Navigation to Booking Policy Screen

The `BookingPolicyScreen.tsx` is already created. You need to add it to your navigation stack.

In your main navigator file (likely `navigation/OwnerNavigator.tsx` or similar):

```typescript
import BookingPolicyScreen from '../screens/BookingPolicyScreen';

// Add to stack
<Stack.Screen 
  name="BookingPolicy" 
  component={BookingPolicyScreen}
  options={{ title: 'Booking Policies' }}
/>
```

### 3. Add Menu Item

Add a button/link in your owner dashboard or settings screen:

```typescript
<TouchableOpacity onPress={() => navigation.navigate('BookingPolicy')}>
  <Text>Manage Booking Policies</Text>
</TouchableOpacity>
```

### 4. Test UI Features

#### Test Duration Constraints
1. Open Booking Policy screen
2. Set "Min Duration" to 60 minutes
3. Set "Max Duration" to 90 minutes
4. Click "Save Policy"
5. Verify success message

#### Test Recurring Blackout
1. Click "+" next to "Recurring Blackouts"
2. Enter name: "Morning Maintenance"
3. Select "WEEKLY"
4. Click "Mon", "Wed", "Fri" buttons
5. Set time: 09:00 - 10:00
6. Set effective from: Current date
7. Click "Add Blackout"
8. Verify blackout appears in list

#### Test Maintenance Window
1. Click "+" next to "Maintenance Windows"
2. Enter name: "Field Repair"
3. Enter start: 2025-12-20 10:00
4. Enter end: 2025-12-20 16:00
5. Enter reason: "Sprinkler system repair"
6. Click "Add Maintenance"
7. Verify maintenance window appears in list

#### Test Cancellation Policy
1. Set "Free Cancel Window" to 120 minutes
2. Set "Fee After Window" to 25%
3. Click "Save Policy"
4. Verify saved successfully

## Integration Testing

### Test Policy Evaluation During Slot Generation

The backend controller includes `checkSlotAvailability` function that evaluates policies. To integrate:

1. **In slot generation flow**, after creating slots, filter them:

```javascript
const BookingPolicy = require('../models/BookingPolicy');
const { checkSlotAvailability } = require('../controllers/bookingPolicyController');

// After generating slots
const policy = await BookingPolicy.findOne({ 
  owner: ownerId, 
  status: 'ACTIVE' 
}).sort({ priority: -1 });

if (policy) {
  slots = slots.filter(slot => {
    const check = checkSlotAvailability(slot, policy);
    return check.available;
  });
}
```

2. **Test scenario**: 
   - Create weekly blackout for Monday 9-10 AM
   - Generate week slots
   - Verify Monday 9-10 AM slot is NOT created

### Test User Booking Flow

When users try to book:

```javascript
// In booking endpoint
const policy = await BookingPolicy.findOne({ 
  owner: slot.owner, 
  status: 'ACTIVE' 
});

if (policy) {
  const check = checkSlotAvailability(slot, policy);
  if (!check.available) {
    return res.status(400).json({ error: check.reason });
  }
}
```

## Expected Behaviors

### Duration Constraints
- User tries to book 45 min when min is 60: ❌ Rejected
- User books 90 min when max is 120: ✅ Allowed

### Lead Time
- User tries to book slot starting in 30 min when min_lead_time is 60: ❌ Rejected
- User books 2 hours in advance when min_lead_time is 60: ✅ Allowed

### Advance Booking
- User tries to book 45 days ahead when max is 30: ❌ Rejected
- User books 15 days ahead when max is 30: ✅ Allowed

### Recurring Blackouts
- DAILY: Blocks same time every day
- WEEKLY: Blocks specific days (Mon, Wed, Fri at 9-10 AM)
- MONTHLY: Blocks specific day of month (15th at 2-3 PM)

### Maintenance Windows
- One-time blocks for specific date/time ranges
- Example: Dec 15, 2025, 8 AM - 5 PM blocked for renovation

### Cancellation Policy
- Before window (e.g., 2+ hours before): 100% refund
- After window (e.g., 1 hour before): Charge cancellation fee (e.g., 25%)

## Verification Checklist

### Backend
- [ ] Policy CRUD operations work
- [ ] Policies saved to MongoDB
- [ ] Recurring blackouts parsed correctly
- [ ] Maintenance windows stored properly
- [ ] Policy retrieval by turf/unit works

### Frontend
- [ ] Screen loads without errors
- [ ] Form inputs work
- [ ] Blackout form appears/hides
- [ ] Day selection toggles work
- [ ] Maintenance form works
- [ ] Save button triggers API call
- [ ] Success/error messages display
- [ ] Policies reload after save

### Integration
- [ ] Slot generation respects blackouts
- [ ] Booking validation checks policies
- [ ] Duration constraints enforced
- [ ] Lead time validated
- [ ] Advance booking limit enforced
- [ ] Cancellation fee calculated correctly

## Troubleshooting

### "Policy not found" error
- Check authentication token is valid
- Verify owner has created a policy
- Check database for BookingPolicy collection

### Blackouts not working
- Verify `days_of_week` bitmask is correct
- Check `effective_from` date is in past
- Ensure `status` is "ACTIVE"
- Check time format is HH:MM (24-hour)

### Frontend not loading
- Check API_URL in environment config
- Verify backend server is running
- Check network connectivity
- Look for console errors

### Dates not parsing
- Use ISO 8601 format: YYYY-MM-DD or YYYY-MM-DDTHH:MM:SSZ
- Check timezone handling
- Verify Date objects are valid

## Next Steps

1. **Add to navigation** - Link BookingPolicyScreen in your app
2. **Test CRUD** - Create, read, update policies
3. **Integrate with slots** - Filter generated slots based on policies
4. **Test booking flow** - Validate bookings against policies
5. **Add UI indicators** - Show policy info on booking screens
6. **Add notifications** - Inform users about blackouts/maintenance

## API Reference

### Endpoints
- `POST /booking/policy` - Upsert policy
- `GET /booking/policy?turfId=&unitId=` - Get policy
- `GET /booking/policies` - List all policies
- `DELETE /booking/policy/:id` - Delete policy

### Models
- `BookingPolicy` - Main policy document
- `RecurringBlackout` - Embedded in policy
- `MaintenanceWindow` - Embedded in policy

### Helper Functions
- `checkSlotAvailability(slot, policy)` - Returns `{ available: boolean, reason?: string }`
