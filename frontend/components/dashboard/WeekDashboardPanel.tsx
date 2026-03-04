import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, StyleSheet, TextInput, ActivityIndicator } from 'react-native';
import TouchableOpacity from '../common/TouchableOpacity';
import SlotsService from '../../services/slots';

const HALF_SEGMENTS = 48;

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
  const loadWeekDetails = async (week: WeekSummary) => {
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
          if (selectedSport !== 'all') {
            const ruleSport = (r.metadata?.sport || r.sport || 'football').toLowerCase();
            if (ruleSport !== selectedSport.toLowerCase()) return false;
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

          timeRanges.forEach((tr: any) => {
            const [sh, sm] = tr.start.split(':').map(Number);
            const [eh, em] = tr.end.split(':').map(Number);
            let sIdx = sh * 2 + (sm >= 30 ? 1 : 0);
            let eIdx = eh * 2 + (em > 0 ? (em >= 30 ? 1 : 0) : 0);
            if (tr.end === '24:00' || (eh === 0 && em === 0)) eIdx = HALF_SEGMENTS;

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
                const category = r.metadata?.category || 'base';
                if (!sportsData[sport].prices[category] || sportsData[sport].prices[category] < r.price) {
                  sportsData[sport].prices[category] = r.price;
                }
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
    } catch (error) {
      console.error('Error loading week details:', error);
    } finally {
      setDetailLoading(false);
    }
  };

  const getSlotColor = (value: number, hasConflict: boolean): string => {
    if (hasConflict) return '#ff5722';
    if (value === -1) return '#ef5350';
    if (value === 0) return '#37474f';
    if (value > 0 && value <= 200) return '#4caf50';
    if (value > 200 && value <= 400) return '#2196f3';
    if (value > 400 && value <= 600) return '#9c27b0';
    return '#ff9800';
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
            style={[styles.slotBlock, { backgroundColor: getSlotColor(value, conflictSlots[idx]) }]}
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
            onPress={() => { setSelectedSport('all'); loadWeekDetails(selectedWeek!); }}
          >
            <Text style={[styles.sportChipText, selectedSport === 'all' && styles.sportChipTextActive]}>All</Text>
          </TouchableOpacity>
          {availableSports.map(sport => (
            <TouchableOpacity
              key={sport}
              style={[styles.sportChip, selectedSport === sport && styles.sportChipActive]}
              onPress={() => { setSelectedSport(sport); loadWeekDetails(selectedWeek!); }}
            >
              <Text style={[styles.sportChipText, selectedSport === sport && styles.sportChipTextActive]}>
                {sport.charAt(0).toUpperCase() + sport.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Legend */}
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendColor, { backgroundColor: '#37474f' }]} />
          <Text style={styles.legendText}>No Config</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendColor, { backgroundColor: '#4caf50' }]} />
          <Text style={styles.legendText}>₹1-200</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendColor, { backgroundColor: '#2196f3' }]} />
          <Text style={styles.legendText}>₹201-400</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendColor, { backgroundColor: '#9c27b0' }]} />
          <Text style={styles.legendText}>₹401-600</Text>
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

export default WeekDashboardPanel;
