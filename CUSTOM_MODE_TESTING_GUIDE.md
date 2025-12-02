# Custom Mode Testing Guide

## Features Implemented

### 1. **Slot Status Counters**
- Open Slots counter
- Closed Slots counter  
- Priced Slots counter
- These counters update in real-time based on staged and existing rules

### 2. **Split Pricing Support (Half/Full Court)**
- When multiple turf units exist (added via "Add Other Sports"), split pricing is enabled
- Separate input fields for Half Price and Full Price
- Base price setting for both half and full

### 3. **Base Price Functionality**
- Quick base price setter (like week mode)
- For split mode: separate Half Base and Full Base inputs
- For regular mode: single Base Price input
- "Set Base" button applies base price to selected hours

### 4. **Range-Based Rule Application**
- Rules are scoped to the selected date range (Start Date → End Date)
- Rules apply only to selected days (Weekdays/Weekend/Individual days)
- Rules apply only to selected hours (48 half-hour slots)
- Exclusion dates work within the range

### 5. **Visual Improvements**
- Stadium-style hour slots (matching week mode)
- 48 half-hour slots with football pitch visualization
- Time labels in AM/PM format
- Selected slots highlighted with blue border

---

## Testing Steps

### Test 1: Basic Rule Creation
**Objective:** Verify basic custom rule creation works

1. Navigate to Create Slots screen
2. Select "CUSTOM" mode
3. Set Start Date: `2025-12-05` (Friday)
4. Set End Date: `2025-12-07` (Sunday)
5. Select Days: Click "Weekend" (should select Sat & Sun)
6. Select Hours: Click a few hour slots (e.g., 6:00 PM, 6:30 PM, 7:00 PM)
7. Action: Select "Close"
8. Click "Stage Rule"
9. **Expected:** Rule appears in "Staged Rules" section
10. **Verify:** Closed Slots counter increases

---

### Test 2: Range Filtering - Weekdays Only
**Objective:** Rules should only apply to selected days within range

1. Set Start Date: `2025-12-01` (Monday)
2. Set End Date: `2025-12-07` (Sunday)
3. Select Days: Click "Weekdays" only
4. Select Hours: Select 8:00 AM - 10:00 AM slots
5. Action: Select "Price", enter ₹500
6. Click "Stage Rule"
7. **Expected:** Rule applies only to Mon-Fri within range, not Sat-Sun
8. **Verify:** Check slot counters - should reflect weekday-only pricing

---

### Test 3: Exclusion Dates
**Objective:** Verify exclusion dates work correctly

1. Set Start Date: `2025-12-01`
2. Set End Date: `2025-12-15`
3. Select Days: "Weekdays"
4. In "Exclusions" field, enter: `2025-12-05,2025-12-10`
5. Select Hours: 6:00 PM - 8:00 PM
6. Action: "Close"
7. Click "Stage Rule"
8. **Expected:** Rule applies to all weekdays EXCEPT Dec 5 and Dec 10
9. **Verify:** Staged rule shows exclusions listed

---

### Test 4: Split Pricing (Half/Full)
**Objective:** Test split pricing when multiple sports added

**Prerequisites:** Add at least one other sport (Cricket Nets or Badminton)

1. Go to "Add Other Sports" section
2. Add Cricket Nets (Net 1) or Badminton Court
3. Return to Custom mode
4. **Verify:** You now see "Half Base" and "Full Base" input fields
5. Set Half Base: ₹300
6. Set Full Base: ₹500
7. Select some hours
8. Click "Set Base"
9. **Expected:** Action changes to "Price" with half/full values filled
10. Click "Stage Rule"
11. **Verify:** Rule shows split pricing in preview

---

### Test 5: Base Price Quick Set
**Objective:** Verify base price functionality

**For Regular Mode (single turf):**
1. Enter Base Price: ₹600
2. Select hours: 2:00 PM - 4:00 PM
3. Click "Set Base"
4. **Expected:** Action switches to "Price", price field shows ₹600
5. Can now stage the rule

**For Split Mode:**
1. Enter Half Base: ₹400, Full Base: ₹700
2. Select hours
3. Click "Set Base"
4. **Expected:** Half Price and Full Price fields populated
5. Stage rule

---

### Test 6: Slot Counter Accuracy
**Objective:** Verify counters reflect actual slot states

1. Clear all staged rules
2. **Initial State:** All 48 slots should show as "Open"
   - Open Slots: 48
   - Closed Slots: 0
   - Priced Slots: 0

3. **Stage Closing Rule:**
   - Select 10:00 PM - 12:00 AM (4 half-hour slots)
   - Action: Close
   - Stage rule
   - **Expected:** Open: 44, Closed: 4, Priced: 0

4. **Stage Pricing Rule:**
   - Select 6:00 PM - 8:00 PM (4 slots)
   - Action: Price ₹800
   - Stage rule
   - **Expected:** Open: 40, Closed: 4, Priced: 4

5. **Stage Overlapping Rule:**
   - Try to select already closed/priced hours
   - **Expected:** Should show conflict alert

---

### Test 7: Rule Editing
**Objective:** Test editing existing rules

1. Stage a rule (e.g., Close 8:00 PM - 10:00 PM, Weekdays)
2. Click "Show Rules"
3. In Staged Rules, click "Edit" on the rule
4. **Expected:** Form fields populate with rule values
5. Change hours to 9:00 PM - 11:00 PM
6. Click "Update Rule"
7. **Verify:** Rule updates, counters recalculate

---

### Test 8: Multiple Overlapping Ranges
**Objective:** Test different ranges with different days

**Scenario:** Weekend premium pricing vs Weekday regular pricing

1. **First Rule - Weekday Regular:**
   - Date: Dec 1-15
   - Days: Weekdays
   - Hours: 6:00 PM - 10:00 PM
   - Price: ₹600
   - Stage

2. **Second Rule - Weekend Premium:**
   - Date: Dec 1-15 (same range)
   - Days: Weekend
   - Hours: 6:00 PM - 10:00 PM
   - Price: ₹900
   - Stage

3. **Expected:** Both rules stage successfully (no conflict since different days)
4. **Verify:** Slot counters show combined effect

---

### Test 9: Date Range Validation
**Objective:** Ensure rules respect date boundaries

1. Set Start: `2025-12-10`
2. Set End: `2025-12-20`
3. Try entering exclusion: `2025-12-25` (outside range)
4. Stage rule
5. **Expected:** Alert showing "Ignored outside range: 2025-12-25"

---

### Test 10: Complex Scenario - Full Week Setup
**Objective:** Create a realistic weekly schedule

1. **Morning Hours (All Days):**
   - Date: Dec 1-7
   - Days: All (click Weekdays + Weekend)
   - Hours: 6:00 AM - 12:00 PM
   - Price: ₹400
   - Stage

2. **Afternoon Regular (Weekdays):**
   - Date: Dec 1-7
   - Days: Weekdays
   - Hours: 12:00 PM - 6:00 PM
   - Price: ₹500
   - Stage

3. **Evening Peak (All Days):**
   - Date: Dec 1-7
   - Days: All
   - Hours: 6:00 PM - 11:00 PM
   - Price: ₹800
   - Stage

4. **Late Night Closed:**
   - Date: Dec 1-7
   - Days: All
   - Hours: 11:00 PM - 6:00 AM
   - Action: Close
   - Stage

5. **Holiday Exclusion:**
   - Add exclusion: `2025-12-05`
   - **Expected:** Rules won't apply on Dec 5

6. **Final Verification:**
   - Check slot counters
   - Review all staged rules
   - Click "Save Changes" / "Generate Slots"

---

## Expected Behaviors

### Slot Selection
- ✅ Click to select/deselect individual half-hour slots
- ✅ Selected slots show bright green field with blue border
- ✅ Unselected slots show dimmed field
- ✅ Locked slots (from existing rules) show 50% opacity with strikethrough time

### Days Selection
- ✅ "Weekdays" selects Mon-Fri
- ✅ "Weekend" selects Sat-Sun
- ✅ Individual day buttons toggle on/off
- ✅ Selected days show blue background

### Preset Buttons
- ✅ "Select All" → selects all 48 slots
- ✅ "Peak 6-10 PM" → selects evening slots
- ✅ "Morning 6-10 AM" → selects morning slots
- ✅ "Off-peak" → selects non-peak hours
- ✅ "Clear" → deselects all hours
- ✅ "Keep Price" → toggle to retain price when editing

### Conflict Detection
- ✅ Cannot stage overlapping rules (same date range + days + hours)
- ✅ Shows which existing rule conflicts
- ✅ Offers options: View, Edit Rule, or Cancel

### Rule Preview
- ✅ Shows action (CLOSE/PRICE)
- ✅ Shows date range
- ✅ Shows days of week
- ✅ Shows time ranges
- ✅ Shows price (if applicable)
- ✅ Shows exclusion dates

---

## Common Issues & Solutions

### Issue: "Split pricing not showing"
**Solution:** Make sure you've added at least one other sport unit (Cricket Nets or Badminton Court). Split pricing only activates when multiple units exist.

### Issue: "Counters not updating"
**Solution:** Counters recalculate when:
- Staged rules change
- Existing rules are fetched
- Date range changes
- Selected days change

### Issue: "Cannot stage rule - conflict"
**Solution:** Check:
- Are you trying to overlap with existing saved rule?
- Is there a staged rule with same parameters?
- Edit or delete the conflicting rule first

### Issue: "Exclusion dates not working"
**Solution:** 
- Ensure dates are in YYYY-MM-DD format
- Dates must be within the start-end range
- Comma-separate multiple dates: `2025-12-05,2025-12-10`

---

## Success Criteria

✅ **All slot counters display correctly**  
✅ **Split pricing shows when multiple turfs exist**  
✅ **Base price setter works for both modes**  
✅ **Rules scope correctly to date range + selected days**  
✅ **Exclusions properly filter out dates**  
✅ **48 half-hour slots match week mode visually**  
✅ **Conflict detection prevents overlaps**  
✅ **Rule editing/deleting works smoothly**

---

## Notes

- Custom mode now perfectly mirrors Week mode functionality
- All rules are scoped to the selected date range and days
- Exclusions work only within the defined range
- Split pricing automatically activates when layout has multiple units
- Stadium-style slots provide consistent UX across modes

