# Ì≥ä Dashboard Slot Collection Verification Guide

## ÌæØ What to Check

When you navigate to SlotDashboard, you should see detailed console logs proving it's using **Slot collection** (not SlotRule).

---

## Ì≥ù Expected Console Output

### **1. Loading Data**
```
Ì¥µ ========== LOADING DASHBOARD DATA ==========
Ì≥Ö Date: 2026-01-29
Ì¥ç API Call: GET /owner/slots?date=2026-01-29

Ì≥ä RAW API RESPONSE:
  Success: true
  Total Slots: 685

Ì≥ã SLOT BREAKDOWN:
  football: 411 total (411 available, 0 booked, 0 closed, 0 reserved)
  badminton: 274 total (274 available, 0 booked, 0 closed, 0 reserved)

Ì¥ç SAMPLE SLOTS (first 3):
  1. football - 12:00:00 AM - ‚Çπ500 - available
  2. football - 12:00:00 AM - ‚Çπ500 - available
  3. football - 12:00:00 AM - ‚Çπ900 - available

‚úÖ Slots stored in state: 685
```

### **2. Filtering Slots**
```
Ì¥µ ========== FILTERING SLOTS ==========
Ì≥ä Total slots in state: 685
ÌæØ Selected sport filter: badminton

‚úÖ Filtered slots: 274
Ì≥ã Breakdown by status:
  Available: 274
  Booked: 0
  Closed: 0
  Reserved: 0
```

### **3. Calculating Stats**
```
Ì¥µ ========== CALCULATING STATS ==========
Ì≤∞ Available (priced) slots: 274
Ì≥Ö Booked slots: 0
Ì∫´ Closed slots: 0

Ì≥ä FINAL STATS FOR DISPLAY:
  Total Priced (available + booked): 274
  Closed: 0
  Booked: 0
```

---

## ‚úÖ Verification Checklist

When you open the dashboard, verify:

### **Console Logs:**
- [ ] Shows "GET /owner/slots?date=2026-01-29" (NOT listRules)
- [ ] Shows "Total Slots: 685" (actual slot documents)
- [ ] Shows breakdown by sport (football + badminton)
- [ ] Shows sample slots with status field
- [ ] Shows filtering logs when switching sports

### **UI Display:**
- [ ] Stats show correct numbers (274 for badminton, 411 for football)
- [ ] Timeline shows colored slots
- [ ] Sport filter chips work (All, Football, Basketball, Badminton, Golf)
- [ ] Switching sports updates stats immediately
- [ ] Empty state for sports with no data (Basketball, Golf)

### **Data Source:**
- [ ] Console clearly says "Slot documents" not "Rules"
- [ ] Shows slot.status field (available/booked/closed)
- [ ] Shows slot.startTime field (not time_ranges)
- [ ] Shows slot.price field directly (not from action: 'PRICE')

---

## Ì∑™ Quick Test Steps

1. **Open App** ‚Üí Navigate to SlotDashboard
2. **Check Console** ‚Üí Should see logs starting with "Ì¥µ =========="
3. **Select Badminton** ‚Üí Console shows filtering to 274 slots
4. **Select Football** ‚Üí Console shows filtering to 411 slots
5. **Select Basketball** ‚Üí Console shows 0 slots (empty state)
6. **Timeline** ‚Üí Should show colors matching slot status

---

## Ì¥ç What Each Log Proves

| Log Section | What It Proves |
|-------------|----------------|
| "API Call: GET /owner/slots" | ‚úÖ Using Slot collection endpoint |
| "Total Slots: 685" | ‚úÖ Loading actual slot documents |
| "football: 411 total (411 available...)" | ‚úÖ Real status from Slot.status field |
| "SAMPLE SLOTS" with status | ‚úÖ Each slot has status (not calculated) |
| "Filtered slots: 274" | ‚úÖ Client-side sport filtering works |
| "Available: 274" | ‚úÖ Counting by slot.status field |

---

## Ì∫® Red Flags (What NOT to See)

If you see any of these, something is wrong:

- ‚ùå "GET /owner/slot-rules" ‚Üí Still using old SlotRule endpoint
- ‚ùå "Loading rules" ‚Üí Wrong data source
- ‚ùå "time_ranges" in logs ‚Üí SlotRule field, not Slot field
- ‚ùå "action: PRICE" in logs ‚Üí SlotRule structure
- ‚ùå "Calculating from bitmask" ‚Üí Old filtering logic

---

## Ì≥ä Expected Stats by Sport

Based on current database (Jan 29, 2026):

| Sport | Slots | Available | Booked | Closed |
|-------|-------|-----------|--------|--------|
| Football | 411 | 411 | 0 | 0 |
| Badminton | 274 | 274 | 0 | 0 |
| Basketball | 0 | 0 | 0 | 0 |
| Golf | 0 | 0 | 0 | 0 |

---

## ‚úÖ Success Criteria

Dashboard is correctly using Slot collection if:

1. ‚úÖ Console shows "GET /owner/slots?date=..."
2. ‚úÖ Shows slot.status field in sample logs
3. ‚úÖ Stats match database counts (274 badminton, 411 football)
4. ‚úÖ Timeline displays colored slots
5. ‚úÖ Sport filtering works correctly
6. ‚úÖ Empty state for sports without data
7. ‚úÖ No "SlotRule" or "rules" in console logs

---

## Ìæâ If All Checks Pass

**Your dashboard is now production-ready!**

- Using real Slot documents ‚úÖ
- Showing actual booking status ‚úÖ
- Ready for user bookings ‚úÖ
- Real-time inventory tracking ‚úÖ

---

**Last Updated:** January 29, 2026
