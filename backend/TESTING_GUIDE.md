# 🧪 TESTING GUIDE - Golf Slot Sync

## 📋 Current Status
- ✅ Backend code updated with category filtering
- ✅ Auto-generation works (test passed)
- ❌ Frontend "Save & Apply" not creating slots
- ❌ No slots exist in database for golf

## 🔍 The Problem
The "Save & Apply" button calls a DIFFERENT endpoint (`/owner/slots/category-discounts`) that:
- Updates EXISTING slots only
- Does NOT create SlotRules
- Does NOT trigger sync
- Does NOT auto-generate slots

We need to either:
1. Fix this endpoint to create rules and sync
2. OR use a different workflow

## 🧪 Testing Steps

### Step 1: Check Current State
1. Open browser console (F12)
2. Go to Stadium View
3. Select Golf sport
4. Check console for any errors

**Expected**: You should see golf units (Hole 1, Hole 2, Hole 3)

### Step 2: Try "Reset Today" Button (if exists)
This might trigger slot generation.

**Look for**: A button that says "Reset Today" or "Generate Slots"

### Step 3: Set Prices and Click "Save & Apply"
1. Click "Base Price" → Enter ₹400
2. Click "Off Peak" → Should auto-select 1AM-6AM → Enter ₹200
3. Click "Morning" → Should auto-select 6AM-12PM → Enter ₹330
4. Click "Evening" → Should auto-select 6PM-12AM → Enter ₹850
5. Click "Save & Apply"

**Check Console**:
- Frontend logs: Should see "SAVE & APPLY CLICKED"
- Backend terminal: Should see "SAVE CATEGORY DISCOUNTS CALLED"

### Step 4: Check What Happened

**In Browser Console**, look for:
```
✅ Backend response: {...}
```

**In Backend Terminal**, look for:
```
Total slots updated: X
```

If `X = 0`, it means NO SLOTS EXIST in database!

## 📊 What to Report

After testing, tell me:

1. **Console Output** (copy from browser):
   - The "Discount Config" log
   - The "Backend response" log
   - Any errors

2. **Backend Terminal Output** (copy):
   - The full "SAVE CATEGORY DISCOUNTS" section
   - How many slots were updated
   - Any errors

3. **What you see on screen**:
   - Do slot prices change after clicking "Save & Apply"?
   - Are all slots still ₹400?
   - Any error messages?

## 🔧 Quick Fix (If Needed)

If slots don't exist, run this script:
```bash
cd "c:\Users\vijes\Music\turf application\football-turf-\backend"
node scripts/check_golf_state.js
```

This will tell us exactly what's missing.

## 🎯 Expected Behavior (After Fix)

1. Click "Save & Apply"
2. Backend should:
   - Create/update SlotRules
   - Auto-generate slots if DB empty
   - Sync prices to slots
3. Frontend should:
   - Show success message
   - Reload and display updated prices
   - Slots should show category prices (₹200, ₹330, ₹850)

---

## ⚡ Quick Commands

**Check if slots exist**:
```bash
cd "c:\Users\vijes\Music\turf application\football-turf-\backend"
node scripts/check_golf_state.js
```

**Check server logs**:
Look at the terminal where you ran `node server.js`
