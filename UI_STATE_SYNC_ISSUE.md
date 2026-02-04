# UI State vs Database State Issue

## The Problem

**Database**: 0 rules (deleted)  
**UI**: Still shows closed slots (stale React state)

## Why This Happens

### React State Flow:
```
1. User saves changes
2. Backend deletes ALL rules, recreates only new ones
3. Frontend calls: SlotsService.listRules()
4. Backend returns: { rules: [] } (empty)
5. Frontend sets: existingRules = []
6. Frontend calls: rebuildAppliedToday()
7. rebuildAppliedToday() reads existingRules...
   
   PROBLEM: State update is ASYNC!
   - existingRules might still have old data
   - OR timing issue between setState and rebuild
```

### The "3 applied" Section

Shows rules from `appliedToday` state, which is built from `existingRules`.

If `existingRules` doesn't refresh properly, old rules stay visible.

## Test to Confirm

**Refresh the page (F5)**

Expected behavior:
- If it's a React state issue: Closed slots disappear ✅
- If database still has rules: Closed slots remain ❌

## The Fix

When we fix the category preservation bug, we'll also ensure proper state refresh:

```typescript
// After saving
const res = await SlotsService.listRules();
setExistingRules(res.data?.rules || []);

// Force immediate rebuild with new data
setTimeout(() => rebuildAppliedToday(), 100);
```

## Current Diagnosis

Your screenshot shows:
- "3 applied" rules displayed
- Timeline shows closed (red) slots 1-6 AM
- But database has 0 rules

This confirms React state is NOT synced with database after save operation.
