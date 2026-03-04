# Handoff Document — Week Mode Multi-Hour Discount Pricing
## Football Turf Booking App

---

## 1. Project Stack

- **Frontend**: React Native (Expo) — web at `localhost:8081`
- **Backend**: Node.js/Express — `localhost:5001`
- **Database**: MongoDB — `mongodb://127.0.0.1:27017/football-turf-db`
- **Active codebase**: `football-turf-/` folder (all work happens here)

---

## 2. Feature Completed: Week Mode Multi-Hour Discount Pricing

### What was built

Inside **SlotDashboard → Week tab → select a week → select a specific sport** (not "All"), a discount pricing UI was added. It mirrors the existing "Multi-Hour Discount Pricing" that already exists in Today mode.

**Flow:**
1. Owner opens SlotDashboard → Week tab
2. Clicks a week card (e.g. "Mar 20 → Mar 26, 2026")
3. Selects a sport (e.g. "Basketball") — NOT "All"
4. A summary bar appears above the legend: "💰 Multi-Hour Discount Pricing" with per-category base prices and a "⚙️ Configure" button
5. Clicking Configure opens a bottom-sheet Modal with 4 category cards (Off Peak, Morning, Afternoon, Evening)
6. Each card shows:
   - Base price (derived from that week's PRICE rules for the sport)
   - CLOSED banner if all that category's time slots are closed
   - "No price set" message if no rules exist for that category
   - Hours selector (2, 3, 4, 5, 6) + Minutes selector (0, 30)
   - Base Price = flat session price (NOT per-hour × hours)
   - Discounted Price input (user types a lower total price)
   - Savings display (₹ and %)
7. "💾 Save & Apply" saves to:
   - **AsyncStorage** key: `categoryPricing_week_${weekStart}_${sport}` (e.g. `categoryPricing_week_2026-03-20_basketball`)
   - **MongoDB** `CategoryPricing` collection via existing `/owner/slots/category-discounts` endpoint with sport key: `basketball_week_2026-03-20`

---

## 3. Key File Modified

**`football-turf-/frontend/components/dashboard/WeekDashboardPanel.tsx`** (1183 lines)

### What was added to this file:

#### a) Imports (top of file)
```tsx
import { Modal } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
```

#### b) Interface + constant
```tsx
interface DiscountCatConfig {
  basePrice: string;
  selectedHours: number;
  selectedMinutes: number;
  finalPrices: { [k: string]: number | string };
  discounts: { [k: string]: number };
}
const EMPTY_DISCOUNT_CAT = (): DiscountCatConfig => ({
  basePrice: '0', selectedHours: 2, selectedMinutes: 0, finalPrices: {}, discounts: {},
});
```

#### c) State variables (inside component)
```tsx
const [showWeekDiscountModal, setShowWeekDiscountModal] = useState(false);
const [savingWeekDiscount, setSavingWeekDiscount] = useState(false);
const [weekDiscountConfig, setWeekDiscountConfig] = useState<{ [key: string]: DiscountCatConfig }>({
  offpeak: EMPTY_DISCOUNT_CAT(), morning: EMPTY_DISCOUNT_CAT(),
  afternoon: EMPTY_DISCOUNT_CAT(), evening: EMPTY_DISCOUNT_CAT(),
});
const [weekCategoryStatus, setWeekCategoryStatus] = useState<{ [key: string]: string }>({
  offpeak: 'available', morning: 'available', afternoon: 'available', evening: 'available',
});
```

#### d) `loadWeekDetails` signature change
```tsx
// Was: const loadWeekDetails = async (week: WeekSummary) => {
// Now:
const loadWeekDetails = async (week: WeekSummary, sportOverride?: string) => {
  const activeSport = sportOverride ?? selectedSport;
  // All internal references use `activeSport` instead of `selectedSport`
  // to avoid React stale closure bug
```

#### e) Base price derivation block (end of `loadWeekDetails`, after `setDayData(days)`)
- Scans built `days` slot arrays for the selected sport
- Groups slot values by category (offpeak/morning/afternoon/evening) using `inferCategoryFromIdx(idx)`
- Finds the most-common price value per category (mode)
- Detects fully-closed categories
- Loads saved discount from AsyncStorage
- Calls `setWeekDiscountConfig` and `setWeekCategoryStatus`

#### f) Sport chip press handlers (in `renderWeekDetail`)
```tsx
// Pass sport directly to avoid stale closure:
onPress={() => { setSelectedSport('all'); loadWeekDetails(selectedWeek!, 'all'); }}
onPress={() => { setSelectedSport(sport); loadWeekDetails(selectedWeek!, sport); }}
```

#### g) `handleSaveWeekDiscount` function
```tsx
const handleSaveWeekDiscount = async () => {
  const storageKey = `categoryPricing_week_${selectedWeek.dateStart}_${selectedSport}`;
  await AsyncStorage.setItem(storageKey, JSON.stringify(weekDiscountConfig));
  const sportDbKey = `${selectedSport}_week_${selectedWeek.dateStart}`;
  await SlotsService.saveCategoryDiscounts({ sport: sportDbKey, discounts: weekDiscountConfig });
};
```

#### h) `renderWeekCategoryInput(key)` function
- Renders one category card inside the modal
- **CRITICAL**: `autoPrice = bp` (NOT `bp * totalHours`) because week rules store flat session price, not per-hour rate
- Duration key format: `"2.0"` for 2h 0min, `"2.5"` for 2h 30min, `"3.0"` for 3h etc.

#### i) Discount summary bar (inside `renderWeekDetail`, before the legend)
- Only shown when `selectedSport !== 'all'`
- Shows per-category base prices
- Has "⚙️ Configure" button → `setShowWeekDiscountModal(true)`

#### j) Modal (inside main `return()`, after `renderWeekDetail()`/`renderWeekList()`)
- `animationType="slide"`, transparent overlay
- ScrollView with 4 category cards via `renderWeekCategoryInput`
- "💾 Save & Apply" button

#### k) `wStyles` StyleSheet (separate from `styles`, at end of file)
- All new styles prefixed with `wStyles.*`

---

## 4. Backend — No Changes Needed

The existing endpoint handles everything:

```
POST /owner/slots/category-discounts
Body: { sport: "basketball_week_2026-03-20", discounts: { offpeak: {...}, morning: {...}, ... } }
```

Controller: `football-turf-/backend/controllers/slotController.js` → `exports.saveCategoryDiscounts`

It saves to the `CategoryPricing` MongoDB collection keyed by `owner + sport`. Week mode uses a compound sport key so it doesn't conflict with Today mode's data.

---

## 5. Important Domain Knowledge

### Price semantics (CRITICAL)
- **Today mode** Slot documents: `slot.price` = **hourly rate** (₹/hr)
- **Week mode** SlotRule documents: `rule.price` = **flat session price** (total, e.g. ₹1000 per booking)
- Therefore: in the discount modal, `autoPrice = bp` (no multiplication by hours)
- In Today mode: `autoPrice = basePrice * totalHours` (per-hour × hours)

### Category → time index mapping
```
offpeak:   idx 2–11   (1AM–6AM)
morning:   idx 12–23  (6AM–12PM)
afternoon: idx 24–35  (12PM–6PM)
evening:   idx 36–47 + 0–1  (6PM–12AM + midnight)
```

### UTC → IST conversion
Week rule `time_ranges` are stored in UTC. The frontend must add +330 minutes (5h30m) to display correctly. Done via `convertUTCTimeToIST()` in WeekDashboardPanel.

### AsyncStorage keys
| Mode    | Key pattern                                          |
|---------|------------------------------------------------------|
| Today   | `categoryPricing_${sport}`                           |
| Week    | `categoryPricing_week_${weekDateStart}_${sport}`     |

### DB CategoryPricing sport keys
| Mode    | sport field value                                    |
|---------|------------------------------------------------------|
| Today   | `"basketball"`                                       |
| Week    | `"basketball_week_2026-03-20"`                       |

---

## 6. Duration Key Format

Duration keys used in `finalPrices`:
- 2h 0min → `"2.0"`
- 2h 30min → `"2.5"`
- 3h 0min → `"3.0"`
- 3h 30min → `"3.5"`
- etc.

---

## 7. What Is NOT Yet Done / Potential Next Steps

1. **Booking flow integration**: When a user books a week slot, the app should look up `categoryPricing_week_${weekStart}_${sport}` from AsyncStorage and apply the discounted price for the chosen duration. The booking flow currently only checks `categoryPricing_${sport}` (Today mode key). This needs to be extended.

2. **Discount display in dashboard**: After saving, the summary bar currently just shows base prices. Could be enhanced to show "2h: ₹800 (20% off)" style info.

3. **Week start date detection at booking time**: When a user books a slot from a week-mode rule, the booking code needs to know the `weekDateStart` to look up the right AsyncStorage key.

---

## 8. Related Files (for context, not modified)

| File | Purpose |
|------|---------|
| `frontend/screens/SlotDashboardScreen.tsx` | Parent screen; Today mode discount modal lives here (reference implementation) |
| `frontend/screens/CreateSlotsScreen.tsx` | Week slot creation (5499 lines); saves SlotRule with flat session price |
| `frontend/services/slots.ts` | API service; `saveCategoryDiscounts`, `getCategoryPrices` methods |
| `backend/controllers/slotController.js` | `getCategoryPrices`, `saveCategoryDiscounts` endpoints |
| `backend/models/CategoryPricing.js` | MongoDB schema for discount storage |
| `backend/routes/owner.js` | Route: `POST /owner/slots/category-discounts` |
