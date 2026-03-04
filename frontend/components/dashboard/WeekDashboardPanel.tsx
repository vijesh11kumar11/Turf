import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, StyleSheet, TextInput, ActivityIndicator, Modal } from 'react-native';
import TouchableOpacity from '../common/TouchableOpacity';
import AsyncStorage from '@react-native-async-storage/async-storage';
import SlotsService from '../../services/slots';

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

const HALF_SEGMENTS = 48;

// Convert stored UTC time string to IST (UTC+5:30) for correct slot index mapping
const convertUTCTimeToIST = (utcTime: string): string => {
  if (!utcTime || utcTime === '24:00') return '00:00';
  const [hours, minutes] = utcTime.split(':').map(Number);
  const totalMinutes = hours * 60 + minutes + 330; // +5:30 IST offset
  const normalizedMinutes = ((totalMinutes % 1440) + 1440) % 1440;
  const istHours = Math.floor(normalizedMinutes / 60);
  const istMinutes = normalizedMinutes % 60;
  return `${String(istHours).padStart(2, '0')}:${String(istMinutes).padStart(2, '0')}`;
};

// Infer time-of-day category from half-hour slot index
const inferCategoryFromIdx = (idx: number): string => {
  if (idx >= 2 && idx <= 11) return 'offpeak';   // 1AM–6AM
  if (idx >= 12 && idx <= 23) return 'morning';   // 6AM–12PM
  if (idx >= 24 && idx <= 35) return 'afternoon'; // 12PM–6PM
  return 'evening'; // 36–47 (6PM–12AM) and 0–1 (12AM–1AM)
};

interface WeekDashboardPanelProps {
  layoutUnits: any[];
  selectedSport: string;
  setSelectedSport: (sport: string) => void;
  availableSports: string[];
}

interface WeekSummary {
  id: string;
  dateStart: string;
  dateEnd: string;
  sports: string[];
  totalRules: number;
  pricedSlots: number;
  closedSlots: number;
}

interface DayData {
  date: string;
  dateLabel: string;
  weekRangeStart: string | null;
  isFromDifferentWeek: boolean;
  sports: {
    [sport: string]: {
      available: number;
      closed: number;
      priced: number;
      conflicts: number;
      prices: { [category: string]: number };
      slots: number[];
      conflictSlots: boolean[];
    };
  };
}

const WeekDashboardPanel: React.FC<WeekDashboardPanelProps> = ({
  layoutUnits,
  selectedSport,
  setSelectedSport,
  availableSports,
}) => {
  const [searchDate, setSearchDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [allRules, setAllRules] = useState<any[]>([]);
  const [weekSummaries, setWeekSummaries] = useState<WeekSummary[]>([]);
  const [selectedWeek, setSelectedWeek] = useState<WeekSummary | null>(null);
  const [dayData, setDayData] = useState<DayData[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  // Multi-hour discount pricing state
  const [showWeekDiscountModal, setShowWeekDiscountModal] = useState(false);
  const [savingWeekDiscount, setSavingWeekDiscount] = useState(false);
  const [weekDiscountConfig, setWeekDiscountConfig] = useState<{ [key: string]: DiscountCatConfig }>({
    offpeak: EMPTY_DISCOUNT_CAT(), morning: EMPTY_DISCOUNT_CAT(),
    afternoon: EMPTY_DISCOUNT_CAT(), evening: EMPTY_DISCOUNT_CAT(),
  });
  const [weekCategoryStatus, setWeekCategoryStatus] = useState<{ [key: string]: string }>({
    offpeak: 'available', morning: 'available', afternoon: 'available', evening: 'available',
  });

  // Load all week rules on mount
  useEffect(() => {
    loadAllWeeks();
  }, []);

  const loadAllWeeks = async () => {
    try {
      setLoading(true);
      const rulesRes = await SlotsService.listRules();
      const rules = rulesRes.data?.rules || [];
      const weekRules = rules.filter((r: any) => r.mode === 'week');
      setAllRules(weekRules);

      // Group rules by date range to identify unique weeks
      const weekMap = new Map<string, WeekSummary>();
      
      weekRules.forEach((r: any) => {
        const dateStart = new Date(r.date_start).toISOString().slice(0, 10);
        const dateEnd = new Date(r.date_end).toISOString().slice(0, 10);
        const key = `${dateStart}_${dateEnd}`;
        
        if (!weekMap.has(key)) {
          weekMap.set(key, {
            id: key,
            dateStart,
            dateEnd,
            sports: [],
            totalRules: 0,
            pricedSlots: 0,
            closedSlots: 0,
          });
        }
        
        const summary = weekMap.get(key)!;
        summary.totalRules++;
        
        // Track sports
        const sport = (r.metadata?.sport || r.sport || 'football').toLowerCase();
        if (!summary.sports.includes(sport)) {
          summary.sports.push(sport);
        }
        
        // Count priced/closed
        if (r.action === 'PRICE') summary.pricedSlots++;
        if (r.action === 'CLOSE') summary.closedSlots++;
      });

      // Convert to array and sort by date (newest first)
      const summaries = Array.from(weekMap.values()).sort((a, b) => 
        b.dateStart.localeCompare(a.dateStart)
      );
      
      setWeekSummaries(summaries);
    } catch (error) {
      console.error('Error loading weeks:', error);
    } finally {
      setLoading(false);
    }
  };

  // Filter weeks based on search date
  const filteredWeeks = searchDate
    ? weekSummaries.filter(w => {
        // Check if search date falls within this week
        if (/^\d{4}-\d{2}-\d{2}$/.test(searchDate)) {
          return searchDate >= w.dateStart && searchDate <= w.dateEnd;
        }
        // Partial match on date strings
        return w.dateStart.includes(searchDate) || w.dateEnd.includes(searchDate);
      })
    : weekSummaries;

  // Load detailed data for selected week
  const loadWeekDetails = async (week: WeekSummary, sportOverride?: string) => {
    const activeSport = sportOverride ?? selectedSport;
    setSelectedWeek(week);
    setDetailLoading(true);
    
    try {
      const days: DayData[] = [];
      const start = new Date(week.dateStart);
      const end = new Date(week.dateEnd);
      
      // Filter rules for this specific week
      const weekRules = allRules.filter((r: any) => {
        const rStart = new Date(r.date_start).toISOString().slice(0, 10);
        const rEnd = new Date(r.date_end).toISOString().slice(0, 10);
        return rStart === week.dateStart && rEnd === week.dateEnd;
      });

      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        const dateStr = d.toISOString().slice(0, 10);
        const dayOfWeek = d.getDay();
        const dowBit = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
        const dowMask = 1 << dowBit;

        const applicableRules = weekRules.filter((r: any) => {
          if ((r.days_of_week & dowMask) === 0) return false;
          if (activeSport !== 'all') {
            const ruleSport = (r.metadata?.sport || r.sport || 'football').toLowerCase();
            if (ruleSport !== activeSport.toLowerCase()) return false;
          }
          return true;
        });

        const sportsData: DayData['sports'] = {};

        applicableRules.forEach((r: any) => {
          const sport = (r.metadata?.sport || r.sport || 'football').toLowerCase();
          if (!sportsData[sport]) {
            sportsData[sport] = {
              available: 0,
              closed: 0,
              priced: 0,
              conflicts: 0,
              prices: {},
              slots: new Array(HALF_SEGMENTS).fill(0),
              conflictSlots: new Array(HALF_SEGMENTS).fill(false),
            };
          }

          const timeRanges = r.time_ranges && r.time_ranges.length > 0
            ? r.time_ranges
            : [{ start: '00:00', end: '24:00' }];

          // Track whether we've recorded the price for this rule already (once per rule, not per slot)
          let ruleCategoryRecorded = false;

          timeRanges.forEach((tr: any) => {
            // Convert stored UTC times to IST for correct local display
            const istStart = convertUTCTimeToIST(tr.start);
            const istEnd = (tr.end === '24:00') ? '00:00' : convertUTCTimeToIST(tr.end);
            const [sh, sm] = istStart.split(':').map(Number);
            const [eh, em] = istEnd.split(':').map(Number);
            let sIdx = sh * 2 + (sm >= 30 ? 1 : 0);
            let eIdx = eh * 2 + (em >= 30 ? 1 : 0);
            // Original end was 24:00 or converted IST wraps to 00:00 → treat as end of day
            if (tr.end === '24:00' || (istEnd === '00:00' && istStart !== '00:00')) eIdx = HALF_SEGMENTS;
            // Handle midnight wrap-around (e.g. 23:00 IST → 00:00 next day)
            if (eIdx <= sIdx && eIdx !== 0 && eIdx !== HALF_SEGMENTS) eIdx = HALF_SEGMENTS;

            // Record price category once per rule using the start index of the first time range
            if (!ruleCategoryRecorded && r.action === 'PRICE') {
              const inferredCategory = inferCategoryFromIdx(sIdx);
              if (!sportsData[sport].prices[inferredCategory]) {
                sportsData[sport].prices[inferredCategory] = r.price;
              }
              ruleCategoryRecorded = true;
            }

            for (let i = sIdx; i < eIdx && i < HALF_SEGMENTS; i++) {
              const currentValue = sportsData[sport].slots[i];
              const newValue = r.action === 'CLOSE' ? -1 : r.price;

              if (currentValue !== 0 && currentValue !== newValue && !sportsData[sport].conflictSlots[i]) {
                sportsData[sport].conflictSlots[i] = true;
                sportsData[sport].conflicts++;
              }

              if (r.action === 'CLOSE') {
                sportsData[sport].slots[i] = -1;
              } else if (r.action === 'PRICE') {
                sportsData[sport].slots[i] = r.price;
              }
            }
          });
        });

        Object.values(sportsData).forEach(s => {
          s.available = s.slots.filter(v => v > 0).length;
          s.closed = s.slots.filter(v => v === -1).length;
        });

        days.push({
          date: dateStr,
          dateLabel: d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
          weekRangeStart: week.dateStart,
          isFromDifferentWeek: false,
          sports: sportsData,
        });
      }

      setDayData(days);

      // Derive base prices from built day slots and load saved discount config
      if (activeSport !== 'all') {
        const sportKey = activeSport.toLowerCase();
        const sportPrices: { [cat: string]: number[] } = { offpeak: [], morning: [], afternoon: [], evening: [] };
        const sportCounts: { [cat: string]: { total: number; closed: number } } = {
          offpeak: { total: 0, closed: 0 }, morning: { total: 0, closed: 0 },
          afternoon: { total: 0, closed: 0 }, evening: { total: 0, closed: 0 },
        };
        days.forEach(day => {
          const data = day.sports[sportKey];
          if (data) {
            data.slots.forEach((v, idx) => {
              const cat = inferCategoryFromIdx(idx);
              sportCounts[cat].total++;
              if (v === -1) sportCounts[cat].closed++;
              else if (v > 0) sportPrices[cat].push(v);
            });
          }
        });
        const basePrices: { [cat: string]: number } = {};
        const catStatus: { [cat: string]: string } = {};
        const allCats = ['offpeak', 'morning', 'afternoon', 'evening'];
        allCats.forEach(cat => {
          const prices = sportPrices[cat];
          const counts = sportCounts[cat];
          if (prices.length > 0) {
            const freq: { [p: number]: number } = {};
            prices.forEach(p => { freq[p] = (freq[p] || 0) + 1; });
            basePrices[cat] = parseInt(String(Object.entries(freq).sort((a, b) => Number(b[1]) - Number(a[1]))[0][0]));
            catStatus[cat] = 'available';
          } else if (counts.total > 0 && counts.closed === counts.total) {
            basePrices[cat] = 0; catStatus[cat] = 'closed';
          } else {
            basePrices[cat] = 0; catStatus[cat] = 'no_slots';
          }
        });
        // Load previously saved discount from AsyncStorage
        const storageKey = `categoryPricing_week_${week.dateStart}_${activeSport}`;
        let savedDiscount: any = null;
        try {
          const raw = await AsyncStorage.getItem(storageKey);
          if (raw) savedDiscount = JSON.parse(raw);
        } catch { /* ignore */ }
        const newConfig: { [key: string]: DiscountCatConfig } = {
          offpeak:   { ...EMPTY_DISCOUNT_CAT(), basePrice: String(basePrices.offpeak   ?? 0) },
          morning:   { ...EMPTY_DISCOUNT_CAT(), basePrice: String(basePrices.morning   ?? 0) },
          afternoon: { ...EMPTY_DISCOUNT_CAT(), basePrice: String(basePrices.afternoon ?? 0) },
          evening:   { ...EMPTY_DISCOUNT_CAT(), basePrice: String(basePrices.evening   ?? 0) },
        };
        if (savedDiscount) {
          allCats.forEach(cat => {
            if (savedDiscount[cat]) {
              newConfig[cat] = {
                ...newConfig[cat],
                selectedHours: savedDiscount[cat].selectedHours ?? 2,
                selectedMinutes: savedDiscount[cat].selectedMinutes ?? 0,
                finalPrices: savedDiscount[cat].finalPrices ?? {},
                discounts: savedDiscount[cat].discounts ?? {},
              };
            }
          });
        }
        setWeekDiscountConfig(newConfig);
        setWeekCategoryStatus(catStatus);
      }
    } catch (error) {
      console.error('Error loading week details:', error);
    } finally {
      setDetailLoading(false);
    }
  };

  // ─── Multi-hour discount helpers ────────────────────────────────────────────

  const handleSaveWeekDiscount = async () => {
    if (!selectedWeek) return;
    try {
      setSavingWeekDiscount(true);
      const storageKey = `categoryPricing_week_${selectedWeek.dateStart}_${selectedSport}`;
      await AsyncStorage.setItem(storageKey, JSON.stringify(weekDiscountConfig));
      // Use a week-scoped sport key so it's stored separately from Today mode discounts
      const sportDbKey = `${selectedSport}_week_${selectedWeek.dateStart}`;
      await SlotsService.saveCategoryDiscounts({ sport: sportDbKey, discounts: weekDiscountConfig });
      setShowWeekDiscountModal(false);
    } catch (error: any) {
      console.error('Error saving week discount:', error);
      setShowWeekDiscountModal(false);
    } finally {
      setSavingWeekDiscount(false);
    }
  };

  const renderWeekCategoryInput = (key: string) => {
    const cfg = weekDiscountConfig[key];
    const status = weekCategoryStatus[key];
    const bp = parseFloat(cfg.basePrice) || 0;
    const { selectedHours: hours, selectedMinutes: minutes, finalPrices } = cfg;
    const totalHours = hours + minutes / 60;
    const durationKey = `${hours}.${minutes === 30 ? '5' : '0'}`;
    // Week rule price is a flat session price (not per-hour), so base price = auto price for any duration
    const autoPrice = bp;
    const storedValue = finalPrices[durationKey];
    const displayValue = storedValue === undefined || storedValue === '' ? '' : String(storedValue);
    const finalPrice = storedValue === undefined || storedValue === '' ? autoPrice : parseFloat(String(storedValue)) || 0;
    const discountAmt = autoPrice - finalPrice;
    const discountPct = autoPrice > 0 ? Math.round((discountAmt / autoPrice) * 100) : 0;
    const CAT_LABEL: { [k: string]: string } = { offpeak: '🌙 Off Peak', morning: '☀️ Morning', afternoon: '🌤️ Afternoon', evening: '🌆 Evening' };
    const CAT_COLOR: { [k: string]: string } = { offpeak: '#7986cb', morning: '#ff9800', afternoon: '#9c27b0', evening: '#1976d2' };

    const updHours = (h: number) => setWeekDiscountConfig(p => ({ ...p, [key]: { ...p[key], selectedHours: h } }));
    const updMinutes = (m: number) => setWeekDiscountConfig(p => ({ ...p, [key]: { ...p[key], selectedMinutes: m } }));
    const updPrice = (val: string) => {
      const dk = `${hours}.${minutes === 30 ? '5' : '0'}`;
      setWeekDiscountConfig(p => ({ ...p, [key]: { ...p[key], finalPrices: { ...p[key].finalPrices, [dk]: val } } }));
    };

    if (status === 'closed') {
      return (
        <View key={key} style={wStyles.categoryCard}>
          <View style={[wStyles.categoryHeader, { borderLeftColor: '#ef5350' }]}>
            <Text style={wStyles.categoryTitle}>{CAT_LABEL[key]}</Text>
            <View style={wStyles.closedBadge}><Text style={wStyles.closedBadgeText}>CLOSED</Text></View>
          </View>
        </View>
      );
    }
    if (bp === 0) {
      return (
        <View key={key} style={wStyles.categoryCard}>
          <View style={[wStyles.categoryHeader, { borderLeftColor: CAT_COLOR[key] }]}>
            <Text style={wStyles.categoryTitle}>{CAT_LABEL[key]}</Text>
          </View>
          <Text style={wStyles.noPriceText}>No price set — configure in Create Slots first</Text>
        </View>
      );
    }
    return (
      <View key={key} style={wStyles.categoryCard}>
        <View style={[wStyles.categoryHeader, { borderLeftColor: CAT_COLOR[key] }]}>
          <Text style={wStyles.categoryTitle}>{CAT_LABEL[key]}</Text>
          <Text style={wStyles.basePriceLabel}>Base: ₹{bp}/hr</Text>
        </View>
        {/* Duration selector */}
        <View style={wStyles.durationRow}>
          <View style={wStyles.durationGroup}>
            <Text style={wStyles.durationLabel}>Hours</Text>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {[2, 3, 4, 5, 6].map(h => (
                <TouchableOpacity key={h} onPress={() => updHours(h)}
                  style={[wStyles.durationChip, hours === h && wStyles.durationChipActive]}>
                  <Text style={[wStyles.durationChipText, hours === h && wStyles.durationChipTextActive]}>{h}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <View style={wStyles.durationGroup}>
            <Text style={wStyles.durationLabel}>Min</Text>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {[0, 30].map(m => (
                <TouchableOpacity key={m} onPress={() => updMinutes(m)}
                  style={[wStyles.durationChip, minutes === m && wStyles.durationChipActive]}>
                  <Text style={[wStyles.durationChipText, minutes === m && wStyles.durationChipTextActive]}>{m}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
        {/* Price calculation row */}
        <View style={wStyles.priceCalcRow}>
          <View style={{ flex: 1 }}>
            <Text style={wStyles.calcLabel}>Base Price ({totalHours}h)</Text>
            <Text style={wStyles.calcValue}>₹{autoPrice}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={wStyles.calcLabel}>Discounted Price</Text>
            <TextInput
              style={wStyles.discountInput}
              value={displayValue}
              onChangeText={updPrice}
              keyboardType="numeric"
              placeholder={String(autoPrice)}
              placeholderTextColor="#5a7a94"
            />
          </View>
          <View style={{ flex: 1, alignItems: 'flex-end' }}>
            <Text style={wStyles.calcLabel}>Savings</Text>
            <Text style={{ color: discountAmt > 0 ? '#4caf50' : '#90a4ae', fontSize: 14, fontWeight: '600' }}>
              {discountAmt > 0 ? `₹${discountAmt} (${discountPct}%)` : 'No discount'}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  // ─────────────────────────────────────────────────────────────────────────────

  // Color slots by time-of-day category (matches CreateSlotsScreen category definitions)
  const getSlotColor = (value: number, hasConflict: boolean, idx: number): string => {
    if (hasConflict) return '#ff5722';  // Overlap — red-orange
    if (value === -1) return '#ef5350'; // Closed — red
    if (value === 0) return '#37474f';  // No config — grey
    // Priced: color by category (time of day)
    if (idx >= 2 && idx <= 11) return '#7986cb';  // Offpeak (1AM–6AM) — indigo
    if (idx >= 12 && idx <= 23) return '#ff9800'; // Morning (6AM–12PM) — orange
    if (idx >= 24 && idx <= 35) return '#9c27b0'; // Afternoon (12PM–6PM) — purple
    return '#1976d2'; // Evening (6PM–12AM) + midnight — blue
  };

  const renderTimeline = (slots: number[], conflictSlots: boolean[]) => (
    <View style={styles.timeline}>
      <View style={styles.timeLabels}>
        <Text style={styles.timeLabel}>12AM</Text>
        <Text style={styles.timeLabel}>6AM</Text>
        <Text style={styles.timeLabel}>12PM</Text>
        <Text style={styles.timeLabel}>6PM</Text>
        <Text style={styles.timeLabel}>12AM</Text>
      </View>
      <View style={styles.slotRow}>
        {slots.map((value, idx) => (
          <View
            key={idx}
            style={[styles.slotBlock, { backgroundColor: getSlotColor(value, conflictSlots[idx], idx) }]}
          />
        ))}
      </View>
    </View>
  );

  const formatDateRange = (start: string, end: string) => {
    const s = new Date(start);
    const e = new Date(end);
    return `${s.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} → ${e.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
  };

  // Render week list view
  const renderWeekList = () => (
    <>
      {/* Search Input */}
      <View style={styles.searchRow}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search by date (YYYY-MM-DD)"
          placeholderTextColor="#64b5f6"
          value={searchDate}
          onChangeText={setSearchDate}
        />
        {searchDate && (
          <TouchableOpacity style={styles.clearBtn} onPress={() => setSearchDate('')}>
            <Text style={styles.clearBtnText}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Week Cards */}
      {filteredWeeks.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>{searchDate ? '🔍' : '📭'}</Text>
          <Text style={styles.emptyTitle}>
            {searchDate ? 'No Weeks Match Search' : 'No Week Slots Created'}
          </Text>
          <Text style={styles.emptySubtitle}>
            {searchDate 
              ? `No week configurations found for "${searchDate}"`
              : 'Go to Create Slots → Week Mode to set up recurring weekly schedules.'
            }
          </Text>
        </View>
      ) : (
        <ScrollView style={styles.weekList}>
          {filteredWeeks.map(week => (
            <TouchableOpacity
              key={week.id}
              style={styles.weekCard}
              onPress={() => loadWeekDetails(week)}
            >
              <View style={styles.weekCardHeader}>
                <Text style={styles.weekCardTitle}>{formatDateRange(week.dateStart, week.dateEnd)}</Text>
                <Text style={styles.weekCardArrow}>→</Text>
              </View>
              
              <View style={styles.weekCardStats}>
                <View style={styles.weekStat}>
                  <Text style={styles.weekStatValue}>{week.totalRules}</Text>
                  <Text style={styles.weekStatLabel}>Rules</Text>
                </View>
                <View style={styles.weekStat}>
                  <Text style={[styles.weekStatValue, { color: '#4caf50' }]}>{week.pricedSlots}</Text>
                  <Text style={styles.weekStatLabel}>Priced</Text>
                </View>
                <View style={styles.weekStat}>
                  <Text style={[styles.weekStatValue, { color: '#ef5350' }]}>{week.closedSlots}</Text>
                  <Text style={styles.weekStatLabel}>Closed</Text>
                </View>
              </View>
              
              <View style={styles.weekCardSports}>
                {week.sports.map(sport => (
                  <View key={sport} style={styles.sportBadge}>
                    <Text style={styles.sportBadgeText}>
                      {sport === 'basketball' ? '🏀' : sport === 'cricket' ? '🏏' : '⚽'} {sport}
                    </Text>
                  </View>
                ))}
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </>
  );

  // Render week detail view
  const renderWeekDetail = () => (
    <>
      {/* Back Button */}
      <TouchableOpacity style={styles.backBtn} onPress={() => setSelectedWeek(null)}>
        <Text style={styles.backBtnText}>← Back to All Weeks</Text>
      </TouchableOpacity>

      {/* Week Header */}
      <View style={styles.detailHeader}>
        <Text style={styles.detailTitle}>{formatDateRange(selectedWeek!.dateStart, selectedWeek!.dateEnd)}</Text>
        <View style={styles.detailSports}>
          {selectedWeek!.sports.map(sport => (
            <View key={sport} style={styles.sportBadge}>
              <Text style={styles.sportBadgeText}>
                {sport === 'basketball' ? '🏀' : sport === 'cricket' ? '🏏' : '⚽'} {sport}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {/* Sport Filter */}
      <View style={styles.sportFilter}>
        <Text style={styles.sportFilterLabel}>Sport:</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <TouchableOpacity
            style={[styles.sportChip, selectedSport === 'all' && styles.sportChipActive]}
            onPress={() => { setSelectedSport('all'); loadWeekDetails(selectedWeek!, 'all'); }}
          >
            <Text style={[styles.sportChipText, selectedSport === 'all' && styles.sportChipTextActive]}>All</Text>
          </TouchableOpacity>
          {availableSports.map(sport => (
            <TouchableOpacity
              key={sport}
              style={[styles.sportChip, selectedSport === sport && styles.sportChipActive]}
              onPress={() => { setSelectedSport(sport); loadWeekDetails(selectedWeek!, sport); }}
            >
              <Text style={[styles.sportChipText, selectedSport === sport && styles.sportChipTextActive]}>
                {sport.charAt(0).toUpperCase() + sport.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Multi-Hour Discount Pricing summary (only when a specific sport is selected) */}
      {selectedSport !== 'all' && (
        <View style={wStyles.discountBar}>
          <View style={{ flex: 1 }}>
            <Text style={wStyles.discountBarTitle}>💰 Multi-Hour Discount Pricing</Text>
            <Text style={wStyles.discountBarSub} numberOfLines={1}>
              {(['offpeak', 'morning', 'afternoon', 'evening'] as const).map(cat => {
                const cfg = weekDiscountConfig[cat];
                const st = weekCategoryStatus[cat];
                const emoji = cat === 'offpeak' ? '🌙' : cat === 'morning' ? '☀️' : cat === 'afternoon' ? '🌤️' : '🌆';
                const label = cat === 'offpeak' ? 'Off Peak' : cat.charAt(0).toUpperCase() + cat.slice(1);
                if (st === 'closed') return `${emoji}${label}:CLOSED`;
                if (!cfg || parseFloat(cfg.basePrice) === 0) return `${emoji}${label}:—`;
                return `${emoji}${label}:₹${cfg.basePrice}/hr`;
              }).join('  ')}
            </Text>
          </View>
          <TouchableOpacity style={wStyles.discountConfigBtn} onPress={() => setShowWeekDiscountModal(true)}>
            <Text style={wStyles.discountConfigBtnText}>⚙️ Configure</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Legend */}
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendColor, { backgroundColor: '#37474f' }]} />
          <Text style={styles.legendText}>No Config</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendColor, { backgroundColor: '#7986cb' }]} />
          <Text style={styles.legendText}>🌙 Off Peak</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendColor, { backgroundColor: '#ff9800' }]} />
          <Text style={styles.legendText}>☀️ Morning</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendColor, { backgroundColor: '#9c27b0' }]} />
          <Text style={styles.legendText}>🌤️ Afternoon</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendColor, { backgroundColor: '#1976d2' }]} />
          <Text style={styles.legendText}>🌆 Evening</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendColor, { backgroundColor: '#ef5350' }]} />
          <Text style={styles.legendText}>Closed</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendColor, { backgroundColor: '#ff5722' }]} />
          <Text style={styles.legendText}>⚠️ Overlap</Text>
        </View>
      </View>

      {/* Day Cards */}
      {detailLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#1976d2" />
          <Text style={styles.loadingText}>Loading week details...</Text>
        </View>
      ) : (
        <ScrollView style={styles.dayList}>
          {dayData.map(day => {
            const sports = selectedSport === 'all'
              ? Object.keys(day.sports)
              : Object.keys(day.sports).filter(s => s === selectedSport);

            return (
              <View key={day.date} style={styles.dayCard}>
                <View style={styles.dayHeader}>
                  <Text style={styles.dayTitle}>{day.dateLabel}</Text>
                </View>

                {sports.length === 0 && (
                  <View style={styles.noRulesBox}>
                    <Text style={styles.noRulesText}>No slots configured for this day</Text>
                  </View>
                )}

                {sports.map(sport => {
                  const data = day.sports[sport];
                  return (
                    <View key={sport} style={styles.sportSection}>
                      <Text style={styles.sportTitle}>
                        {sport.charAt(0).toUpperCase() + sport.slice(1)}
                      </Text>

                      <View style={styles.statsRow}>
                        <View style={styles.statBox}>
                          <Text style={styles.statValue}>{data.available}</Text>
                          <Text style={styles.statLabel}>Available</Text>
                        </View>
                        <View style={styles.statBox}>
                          <Text style={[styles.statValue, { color: '#ef5350' }]}>{data.closed}</Text>
                          <Text style={styles.statLabel}>Closed</Text>
                        </View>
                        {data.conflicts > 0 && (
                          <View style={[styles.statBox, styles.conflictBox]}>
                            <Text style={[styles.statValue, { color: '#ff5722' }]}>{data.conflicts}</Text>
                            <Text style={styles.statLabel}>⚠️ Overlap</Text>
                          </View>
                        )}
                      </View>

                      {Object.keys(data.prices).length > 0 && (
                        <View style={styles.pricesRow}>
                          {Object.entries(data.prices).map(([cat, price]) => (
                            <View key={cat} style={styles.priceTag}>
                              <Text style={styles.priceCategory}>
                                {cat === 'offpeak' ? '🌙' : cat === 'morning' ? '☀️' : cat === 'afternoon' ? '🌤️' : cat === 'evening' ? '🌆' : '💰'} {cat}
                              </Text>
                              <Text style={styles.priceValue}>₹{price}</Text>
                            </View>
                          ))}
                        </View>
                      )}

                      {renderTimeline(data.slots, data.conflictSlots)}
                    </View>
                  );
                })}
              </View>
            );
          })}
        </ScrollView>
      )}
    </>
  );

  return (
    <View style={styles.container}>
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#1976d2" />
          <Text style={styles.loadingText}>Loading week configurations...</Text>
        </View>
      ) : selectedWeek ? (
        renderWeekDetail()
      ) : (
        renderWeekList()
      )}

      {/* ─── Multi-Hour Discount Modal ─────────────────────────────────── */}
      <Modal
        visible={showWeekDiscountModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowWeekDiscountModal(false)}
      >
        <View style={wStyles.modalOverlay}>
          <View style={wStyles.modalContainer}>
            <View style={wStyles.modalHeader}>
              <Text style={wStyles.modalTitle}>⚙️ Multi-Hour Discount Pricing</Text>
              <Text style={wStyles.modalSubtitle}>
                {selectedSport.charAt(0).toUpperCase() + selectedSport.slice(1)}
                {selectedWeek ? `  ·  ${formatDateRange(selectedWeek.dateStart, selectedWeek.dateEnd)}` : ''}
              </Text>
              <TouchableOpacity onPress={() => setShowWeekDiscountModal(false)} style={wStyles.modalCloseBtn}>
                <Text style={wStyles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={{ padding: 16 }} keyboardShouldPersistTaps="handled">
              {(['offpeak', 'morning', 'afternoon', 'evening'] as const).map(k => renderWeekCategoryInput(k))}
            </ScrollView>
            <View style={wStyles.modalFooter}>
              <TouchableOpacity
                style={[wStyles.saveBtn, savingWeekDiscount && { opacity: 0.6 }]}
                onPress={handleSaveWeekDiscount}
                disabled={savingWeekDiscount}
              >
                {savingWeekDiscount
                  ? <ActivityIndicator size="small" color="#fff" />
                  : <Text style={wStyles.saveBtnText}>💾 Save & Apply</Text>
                }
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  searchInput: {
    flex: 1,
    backgroundColor: '#17364d',
    borderRadius: 8,
    padding: 12,
    color: '#e1f5fe',
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#275372',
  },
  clearBtn: {
    marginLeft: 8,
    padding: 8,
    backgroundColor: '#17364d',
    borderRadius: 8,
  },
  clearBtnText: {
    color: '#ef5350',
    fontSize: 16,
    fontWeight: '600',
  },
  weekList: {
    flex: 1,
  },
  weekCard: {
    backgroundColor: '#10293d',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#1e3a52',
  },
  weekCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  weekCardTitle: {
    color: '#e1f5fe',
    fontSize: 16,
    fontWeight: '600',
  },
  weekCardArrow: {
    color: '#64b5f6',
    fontSize: 18,
    fontWeight: '700',
  },
  weekCardStats: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  weekStat: {
    flex: 1,
    backgroundColor: '#17364d',
    borderRadius: 8,
    padding: 10,
    alignItems: 'center',
  },
  weekStatValue: {
    color: '#e1f5fe',
    fontSize: 18,
    fontWeight: '700',
  },
  weekStatLabel: {
    color: '#90a4ae',
    fontSize: 11,
    marginTop: 2,
  },
  weekCardSports: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  sportBadge: {
    backgroundColor: '#1976d2',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  sportBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '500',
  },
  backBtn: {
    marginBottom: 12,
    padding: 8,
  },
  backBtnText: {
    color: '#64b5f6',
    fontSize: 14,
    fontWeight: '600',
  },
  detailHeader: {
    marginBottom: 16,
  },
  detailTitle: {
    color: '#e1f5fe',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
  },
  detailSports: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  sportFilter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  sportFilterLabel: {
    color: '#90a4ae',
    fontSize: 14,
    marginRight: 8,
  },
  sportChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#17364d',
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#275372',
  },
  sportChipActive: {
    backgroundColor: '#1976d2',
    borderColor: '#1976d2',
  },
  sportChipText: {
    color: '#90a4ae',
    fontSize: 13,
  },
  sportChipTextActive: {
    color: '#fff',
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 16,
    gap: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  legendColor: {
    width: 12,
    height: 12,
    borderRadius: 2,
    marginRight: 4,
  },
  legendText: {
    color: '#90a4ae',
    fontSize: 11,
  },
  loadingContainer: {
    alignItems: 'center',
    padding: 40,
  },
  loadingText: {
    color: '#90a4ae',
    marginTop: 12,
  },
  emptyState: {
    alignItems: 'center',
    padding: 40,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyTitle: {
    color: '#e1f5fe',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
  },
  emptySubtitle: {
    color: '#90a4ae',
    fontSize: 14,
    textAlign: 'center',
  },
  dayList: {
    flex: 1,
  },
  dayCard: {
    backgroundColor: '#10293d',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#1e3a52',
  },
  dayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  dayTitle: {
    color: '#e1f5fe',
    fontSize: 16,
    fontWeight: '600',
  },
  noRulesBox: {
    backgroundColor: '#1a3a4f',
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
  },
  noRulesText: {
    color: '#90a4ae',
    fontSize: 13,
  },
  sportSection: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#1e3a52',
  },
  sportTitle: {
    color: '#4fc3f7',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#17364d',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
  },
  conflictBox: {
    backgroundColor: '#3e2723',
    borderWidth: 1,
    borderColor: '#ff5722',
  },
  statValue: {
    color: '#e1f5fe',
    fontSize: 20,
    fontWeight: '700',
  },
  statLabel: {
    color: '#90a4ae',
    fontSize: 11,
    marginTop: 4,
  },
  pricesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  priceTag: {
    backgroundColor: '#17364d',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
  },
  priceCategory: {
    color: '#90a4ae',
    fontSize: 11,
    marginRight: 6,
  },
  priceValue: {
    color: '#4caf50',
    fontSize: 13,
    fontWeight: '600',
  },
  timeline: {
    marginTop: 8,
  },
  timeLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  timeLabel: {
    color: '#64b5f6',
    fontSize: 9,
  },
  slotRow: {
    flexDirection: 'row',
    height: 20,
    borderRadius: 4,
    overflow: 'hidden',
  },
  slotBlock: {
    flex: 1,
    borderRightWidth: 0.5,
    borderRightColor: '#0a1929',
  },
});

const wStyles = StyleSheet.create({
  // Discount summary bar
  discountBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0d2137', borderRadius: 10, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#275372' },
  discountBarTitle: { color: '#e1f5fe', fontSize: 13, fontWeight: '700', marginBottom: 3 },
  discountBarSub: { color: '#90a4ae', fontSize: 11 },
  discountConfigBtn: { backgroundColor: '#1976d2', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, marginLeft: 8 },
  discountConfigBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  // Modal shell
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.78)', justifyContent: 'flex-end' },
  modalContainer: { backgroundColor: '#0d1c2b', borderTopLeftRadius: 18, borderTopRightRadius: 18, maxHeight: '90%' },
  modalHeader: { padding: 16, borderBottomWidth: 1, borderBottomColor: '#1e3a52' },
  modalTitle: { color: '#e1f5fe', fontSize: 18, fontWeight: '700' },
  modalSubtitle: { color: '#90a4ae', fontSize: 12, marginTop: 4 },
  modalCloseBtn: { position: 'absolute', right: 14, top: 14, padding: 6 },
  modalCloseText: { color: '#90a4ae', fontSize: 20, fontWeight: '600' },
  modalFooter: { padding: 16, borderTopWidth: 1, borderTopColor: '#1e3a52' },
  saveBtn: { backgroundColor: '#1976d2', borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  // Category cards inside modal
  categoryCard: { backgroundColor: '#10293d', borderRadius: 10, padding: 14, marginBottom: 12 },
  categoryHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderLeftWidth: 3, paddingLeft: 8, marginBottom: 10 },
  categoryTitle: { color: '#e1f5fe', fontSize: 14, fontWeight: '700' },
  basePriceLabel: { color: '#90a4ae', fontSize: 12 },
  closedBadge: { backgroundColor: '#b71c1c', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  closedBadgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  noPriceText: { color: '#546e7a', fontSize: 12, fontStyle: 'italic' },
  // Duration selector
  durationRow: { flexDirection: 'row', gap: 16, marginBottom: 10 },
  durationGroup: { flex: 1 },
  durationLabel: { color: '#90a4ae', fontSize: 11, marginBottom: 4 },
  durationChip: { paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#17364d', borderRadius: 6, borderWidth: 1, borderColor: '#275372' },
  durationChipActive: { backgroundColor: '#1976d2', borderColor: '#1976d2' },
  durationChipText: { color: '#90a4ae', fontSize: 13 },
  durationChipTextActive: { color: '#fff', fontWeight: '600' },
  // Price calc row
  priceCalcRow: { flexDirection: 'row', gap: 8, backgroundColor: '#0a1929', borderRadius: 8, padding: 10 },
  calcLabel: { color: '#90a4ae', fontSize: 11, marginBottom: 2 },
  calcValue: { color: '#e1f5fe', fontSize: 15, fontWeight: '600' },
  discountInput: { backgroundColor: '#17364d', borderRadius: 6, padding: 8, color: '#e1f5fe', fontSize: 14, borderWidth: 1, borderColor: '#275372', marginTop: 2 },
});

export default WeekDashboardPanel;
