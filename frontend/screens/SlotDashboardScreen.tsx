import React, { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, StyleSheet, ActivityIndicator, Dimensions } from 'react-native';
import TouchableOpacity from '../components/common/TouchableOpacity';
import { useToast } from '../components/common/ToastProvider';
import AsyncStorage from '@react-native-async-storage/async-storage';
import SlotsService from '../services/slots';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';

const { width } = Dimensions.get('window');

type Mode = 'today' | 'week' | 'custom';

const SlotDashboardScreen: React.FC = () => {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const toast = useToast();
  const [mode, setMode] = useState<Mode>('today');
  const [loading, setLoading] = useState(true);
  const [rules, setRules] = useState<any[]>([]);
  const [layoutUnits, setLayoutUnits] = useState<any[]>([]);
  const [selectedSport, setSelectedSport] = useState<string>('all');
  const [sentSports, setSentSports] = useState<string[]>([]); // Sports that have been sent from CreateSlots
  
  const todayISO = new Date().toISOString().slice(0, 10);
  const todayDowIndex = (() => { const d = new Date(); const js = d.getDay(); return (js + 6) % 7 + 1; })(); // 1..7

  // Load data on mount and when screen focuses
  useFocusEffect(
    React.useCallback(() => {
      loadData();
      loadSentSports();
    }, [])
  );

  const loadSentSports = async () => {
    try {
      const sentSport = await AsyncStorage.getItem('dashboardSentSport');
      if (sentSport) {
        setSentSports([sentSport]);
        setSelectedSport(sentSport); // Auto-select the sent sport
      }
    } catch (error) {
      console.error('Error loading sent sports:', error);
    }
  };

  const loadData = async () => {
    try {
      setLoading(true);
      
      // Run cleanup check for Today mode before loading data
      let cleanupHappened = false;
      try {
        const cleanupRes = await SlotsService.checkTodayCleanup();
        if (cleanupRes.data?.deleted > 0) {
          // Clear sent sports when cleanup happens (fresh start for new day)
          await AsyncStorage.removeItem('dashboardSentSport');
          console.log(`Cleanup: ${cleanupRes.data.deleted} old Today rules archived`);
          cleanupHappened = true;
        }
      } catch (cleanupError) {
        console.error('Error during cleanup check:', cleanupError);
        // Continue loading even if cleanup fails
      }
      
      // Load sent sport from AsyncStorage (or clear state if cleanup happened)
      if (cleanupHappened) {
        // Clear state when cleanup happens
        setSentSports([]);
        setSelectedSport('all');
      } else {
        const sentSport = await AsyncStorage.getItem('dashboardSentSport');
        if (sentSport) {
          setSentSports([sentSport]);
          setSelectedSport(sentSport); // Auto-select the sent sport
        } else {
          // No sent sports in storage
          setSentSports([]);
          setSelectedSport('all');
        }
      }
      
      // Load rules
      const rulesRes = await SlotsService.listRules();
      if (rulesRes.data?.rules) {
        setRules(rulesRes.data.rules);
      }
      
      // Load units for sport filtering
      const unitsRes = await SlotsService.listUnits();
      if (unitsRes.data) {
        setLayoutUnits(unitsRes.data);
      }
      
    } catch (error) {
      console.error('Error loading dashboard data:', error);
      toast?.show('Error loading dashboard', { kind: 'error' });
    } finally {
      setLoading(false);
    }
  };

  // Filter rules for today
  const todayRules = rules.filter(r => {
    const startDate = new Date(r.date_start);
    const endDate = new Date(r.date_end);
    const today = new Date(todayISO);
    
    // Check if rule applies to today
    if (startDate > today || endDate < today) return false;
    
    // Check day of week bitmask
    const dayBit = 1 << (todayDowIndex - 1);
    if ((r.days_of_week & dayBit) === 0) return false;
    
    // Check exclusions
    if (r.exclusions?.some((ex: any) => new Date(ex).toISOString().slice(0, 10) === todayISO)) return false;
    
    // Filter by selected sport
    if (selectedSport !== 'all') {
      const ruleSport = r.metadata?.sport?.toLowerCase() || 'football';
      console.log('Rule sport check:', { ruleId: r._id, ruleSport, selectedSport, metadata: r.metadata });
      if (ruleSport !== selectedSport.toLowerCase()) return false;
    }
    
    // REMOVED: Only show rules for sports that have been sent
    // This was filtering out all rules when sentSports was empty
    // if (sentSports.length > 0) {
    //   const ruleSport = r.metadata?.sport?.toLowerCase() || 'football';
    //   if (!sentSports.includes(ruleSport)) return false;
    // }
    
    return true;
  });

  // Calculate statistics
  const priceRules = todayRules.filter(r => r.action === 'PRICE');
  const closeRules = todayRules.filter(r => r.action === 'CLOSE');
  
  // Calculate total priced slots (considering time ranges and units)
  const calculateSlotCount = (rules: any[]) => {
    let totalHalfHours = 0;
    rules.forEach(rule => {
      const ranges = rule.time_ranges && rule.time_ranges.length > 0 
        ? rule.time_ranges 
        : [{ start: '00:00', end: '24:00' }];
      
      ranges.forEach((tr: any) => {
        const [sh, sm] = tr.start.split(':').map(Number);
        const [eh, em] = tr.end.split(':').map(Number);
        const startIdx = sh * 2 + (sm >= 30 ? 1 : 0);
        const endIdx = eh * 2 + (em > 0 ? (em >= 30 ? 1 : 0) : 0);
        totalHalfHours += (endIdx - startIdx);
      });
    });
    return totalHalfHours;
  };

  const pricedSlotCount = calculateSlotCount(priceRules);
  const closedSlotCount = calculateSlotCount(closeRules);

  // Get unique prices
  const uniquePrices = [...new Set(priceRules.map(r => r.price))].sort((a, b) => a - b);
  const avgPrice = uniquePrices.length > 0 
    ? Math.round(uniquePrices.reduce((sum, p) => sum + p, 0) / uniquePrices.length) 
    : 0;

  // Get ALL sports from manage sports (layoutUnits) - always show all available sports
  const availableSports = React.useMemo(() => {
    // Always show all sports from units (manage sports), not just sports with rules
    if (Array.isArray(layoutUnits) && layoutUnits.length > 0) {
      const sportsFromUnits = [...new Set(layoutUnits.map(u => {
        const sport = u.sportId?.name || u.metadata?.sport || 'football';
        return sport.toLowerCase();
      }))];
      
      console.log('Available sports from manage sports (units):', sportsFromUnits);
      return sportsFromUnits;
    }
    
    // Fallback: if no units, show sports from existing rules
    const sportsFromRules = [...new Set(todayRules.map(r => {
      const sport = r.metadata?.sport?.toLowerCase() || 'football';
      return sport;
    }))];
    
    console.log('Fallback: Available sports from rules:', sportsFromRules);
    return sportsFromRules.length > 0 ? sportsFromRules : ['football'];
  }, [layoutUnits, todayRules]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => nav.goBack()} style={styles.backButton}>
          <Text style={styles.backButtonText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Slot Dashboard</Text>
        <View style={styles.headerSpacer} />
      </View>

      {/* Mode Selector */}
      <View style={styles.modeSelector}>
        <TouchableOpacity
          style={[styles.modeButton, mode === 'today' && styles.modeButtonActive]}
          onPress={() => setMode('today')}
        >
          <Text style={[styles.modeButtonText, mode === 'today' && styles.modeButtonTextActive]}>
            Today
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.modeButton, mode === 'week' && styles.modeButtonActive]}
          onPress={() => setMode('week')}
        >
          <Text style={[styles.modeButtonText, mode === 'week' && styles.modeButtonTextActive]}>
            Week
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.modeButton, mode === 'custom' && styles.modeButtonActive]}
          onPress={() => setMode('custom')}
        >
          <Text style={[styles.modeButtonText, mode === 'custom' && styles.modeButtonTextActive]}>
            Custom
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#1976d2" />
          <Text style={styles.loadingText}>Loading dashboard...</Text>
        </View>
      ) : mode === 'today' ? (
        <View style={styles.todayContent}>
          {/* Sport Filter Dropdown */}
          <View style={styles.sportFilterContainer}>
            <Text style={styles.sportFilterLabel}>Sport Filter:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.sportFilterScroll}>
              <TouchableOpacity
                style={[styles.sportChip, selectedSport === 'all' && styles.sportChipActive]}
                onPress={() => setSelectedSport('all')}
              >
                <Text style={[styles.sportChipText, selectedSport === 'all' && styles.sportChipTextActive]}>
                  All Sports
                </Text>
              </TouchableOpacity>
              {availableSports.map(sport => (
                <TouchableOpacity
                  key={sport}
                  style={[styles.sportChip, selectedSport === sport && styles.sportChipActive]}
                  onPress={() => setSelectedSport(sport)}
                >
                  <Text style={[styles.sportChipText, selectedSport === sport && styles.sportChipTextActive]}>
                    {sport.charAt(0).toUpperCase() + sport.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {/* Date Header */}
          <View style={styles.dateCard}>
            <Text style={styles.dateLabel}>Today's Date</Text>
            <Text style={styles.dateValue}>{new Date().toLocaleDateString('en-US', { 
              weekday: 'long', 
              year: 'numeric', 
              month: 'long', 
              day: 'numeric' 
            })}</Text>
          </View>

          {/* Empty State - Show when no rules exist for today */}
          {todayRules.length === 0 && (
            <View style={styles.noDataCard}>
              <Text style={styles.noDataIcon}>📊</Text>
              <Text style={styles.noDataTitle}>No Slots Available</Text>
              <Text style={styles.noDataText}>
                No slots have been created for today yet.
              </Text>
              <Text style={styles.noDataHint}>
                Go to Create Slots → Select a sport → Create pricing/close rules → Click "Generate Slots"
              </Text>
            </View>
          )}

          {/* Stats Cards - Only show if we have rules */}
          {todayRules.length > 0 && (
          <>
          <View style={styles.statsGrid}>
            <View style={[styles.statCard, styles.statCardBlue]}>
              <View style={styles.statIcon}>
                <Text style={styles.statIconText}>💰</Text>
              </View>
              <Text style={styles.statValue}>{pricedSlotCount}</Text>
              <Text style={styles.statLabel}>Priced Slots</Text>
              <Text style={styles.statSubLabel}>(30-min segments)</Text>
            </View>

            <View style={[styles.statCard, styles.statCardRed]}>
              <View style={styles.statIcon}>
                <Text style={styles.statIconText}>🚫</Text>
              </View>
              <Text style={styles.statValue}>{closedSlotCount}</Text>
              <Text style={styles.statLabel}>Closed Slots</Text>
              <Text style={styles.statSubLabel}>(30-min segments)</Text>
            </View>

            <View style={[styles.statCard, styles.statCardGreen]}>
              <View style={styles.statIcon}>
                <Text style={styles.statIconText}>📊</Text>
              </View>
              <Text style={styles.statValue}>₹{avgPrice}</Text>
              <Text style={styles.statLabel}>Avg Price</Text>
              <Text style={styles.statSubLabel}>(per hour)</Text>
            </View>

            <View style={[styles.statCard, styles.statCardPurple]}>
              <View style={styles.statIcon}>
                <Text style={styles.statIconText}>🎯</Text>
              </View>
              <Text style={styles.statValue}>{priceRules.length}</Text>
              <Text style={styles.statLabel}>Price Rules</Text>
              <Text style={styles.statSubLabel}>Active today</Text>
            </View>
          </View>

          {/* Price Breakdown */}
          {uniquePrices.length > 0 && (
            <View style={styles.priceBreakdown}>
              <Text style={styles.sectionTitle}>Price Breakdown</Text>
              <View style={styles.priceList}>
                {uniquePrices.map((price, idx) => {
                  const count = priceRules.filter(r => r.price === price).length;
                  return (
                    <View key={idx} style={styles.priceItem}>
                      <View style={styles.priceItemLeft}>
                        <View style={[styles.priceDot, { backgroundColor: getPriceColor(idx) }]} />
                        <Text style={styles.priceItemPrice}>₹{price}/hour</Text>
                      </View>
                      <Text style={styles.priceItemCount}>{count} rule{count > 1 ? 's' : ''}</Text>
                    </View>
                  );
                })}
              </View>
            </View>
          )}

          {/* Timeline Visual */}
          <View style={styles.timelineSection}>
            <Text style={styles.sectionTitle}>24-Hour Timeline</Text>
            <Text style={styles.sectionSubtitle}>Green = Priced | Red = Closed | Gray = Not Set</Text>
            
            <View style={styles.timeline}>
              {Array.from({ length: 48 }, (_, idx) => {
                const hour = Math.floor(idx / 2);
                const minute = (idx % 2) * 30;
                const timeStr = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
                
                // Check if this slot is priced or closed
                let status = 'empty';
                let price = 0;
                
                // Check close rules first (higher priority)
                for (const rule of closeRules) {
                  const ranges = rule.time_ranges?.length > 0 
                    ? rule.time_ranges 
                    : [{ start: '00:00', end: '24:00' }];
                  
                  for (const tr of ranges) {
                    const [sh, sm] = tr.start.split(':').map(Number);
                    const [eh, em] = tr.end.split(':').map(Number);
                    const startIdx = sh * 2 + (sm >= 30 ? 1 : 0);
                    const endIdx = eh * 2 + (em > 0 ? (em >= 30 ? 1 : 0) : 0);
                    
                    if (idx >= startIdx && idx < endIdx) {
                      status = 'closed';
                      break;
                    }
                  }
                  if (status === 'closed') break;
                }
                
                // Check price rules if not closed
                if (status !== 'closed') {
                  for (const rule of priceRules) {
                    const ranges = rule.time_ranges?.length > 0 
                      ? rule.time_ranges 
                      : [{ start: '00:00', end: '24:00' }];
                    
                    for (const tr of ranges) {
                      const [sh, sm] = tr.start.split(':').map(Number);
                      const [eh, em] = tr.end.split(':').map(Number);
                      const startIdx = sh * 2 + (sm >= 30 ? 1 : 0);
                      const endIdx = eh * 2 + (em > 0 ? (em >= 30 ? 1 : 0) : 0);
                      
                      if (idx >= startIdx && idx < endIdx) {
                        status = 'priced';
                        price = rule.price;
                        break;
                      }
                    }
                    if (status === 'priced') break;
                  }
                }
                
                return (
                  <View
                    key={idx}
                    style={[
                      styles.timelineSlot,
                      status === 'priced' && styles.timelineSlotPriced,
                      status === 'closed' && styles.timelineSlotClosed,
                      status === 'empty' && styles.timelineSlotEmpty,
                    ]}
                  >
                    {idx % 2 === 0 && (
                      <Text style={styles.timelineSlotLabel}>
                        {hour === 0 ? '12' : hour > 12 ? hour - 12 : hour}
                        {hour < 12 ? 'AM' : 'PM'}
                      </Text>
                    )}
                  </View>
                );
              })}
            </View>
          </View>

          {/* Coming Soon: Discount Management */}
          <View style={styles.comingSoonCard}>
            <Text style={styles.comingSoonTitle}>🎉 Coming Soon</Text>
            <Text style={styles.comingSoonText}>
              • Duration-based discounts{'\n'}
              • Booking management{'\n'}
              • Revenue analytics{'\n'}
              • Advanced pricing strategies
            </Text>
          </View>
          </>
          )}

          {/* Refresh Button */}
          <TouchableOpacity style={styles.refreshButton} onPress={loadData}>
            <Text style={styles.refreshButtonText}>🔄 Refresh Dashboard</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.comingSoonContainer}>
          <Text style={styles.comingSoonIcon}>🚧</Text>
          <Text style={styles.comingSoonTitleLarge}>{mode === 'week' ? 'Week' : 'Custom'} Mode</Text>
          <Text style={styles.comingSoonDescription}>
            This feature is coming soon! Stay tuned for updates.
          </Text>
        </View>
      )}
    </ScrollView>
  );
};

// Helper function to get color for price items
const getPriceColor = (index: number): string => {
  const colors = ['#4caf50', '#2196f3', '#ff9800', '#e91e63', '#9c27b0', '#00bcd4'];
  return colors[index % colors.length];
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a1929',
  },
  contentContainer: {
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  backButton: {
    padding: 8,
  },
  backButtonText: {
    color: '#1976d2',
    fontSize: 16,
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#e1f5fe',
  },
  headerSpacer: {
    width: 60,
  },
  modeSelector: {
    flexDirection: 'row',
    backgroundColor: '#10293d',
    borderRadius: 12,
    padding: 4,
    marginBottom: 20,
  },
  modeButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 8,
  },
  modeButtonActive: {
    backgroundColor: '#1976d2',
  },
  modeButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#90a4ae',
  },
  modeButtonTextActive: {
    color: '#ffffff',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  loadingText: {
    color: '#90a4ae',
    marginTop: 12,
    fontSize: 16,
  },
  todayContent: {
    gap: 20,
  },  sportFilterContainer: {
    backgroundColor: '#10293d',
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
  },
  sportFilterLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#e1f5fe',
    marginBottom: 12,
  },
  sportFilterScroll: {
    flexGrow: 0,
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
    fontSize: 14,
    fontWeight: '600',
    color: '#90a4ae',
  },
  sportChipTextActive: {
    color: '#ffffff',
  },
  noDataCard: {
    backgroundColor: '#10293d',
    padding: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#275372',
    borderStyle: 'dashed',
  },
  noDataIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  noDataTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#e1f5fe',
    marginBottom: 8,
  },
  noDataText: {
    fontSize: 15,
    color: '#90a4ae',
    textAlign: 'center',
    marginBottom: 12,
  },
  noDataHint: {
    fontSize: 13,
    color: '#64b5f6',
    textAlign: 'center',
    fontStyle: 'italic',
  },
  dateCard: {
    backgroundColor: '#10293d',
    padding: 20,
    borderRadius: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#1976d2',
  },
  dateLabel: {
    fontSize: 14,
    color: '#90a4ae',
    marginBottom: 4,
  },
  dateValue: {
    fontSize: 18,
    fontWeight: '600',
    color: '#e1f5fe',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  statCard: {
    flex: 1,
    minWidth: (width - 52) / 2,
    backgroundColor: '#10293d',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
  },
  statCardBlue: {
    borderColor: '#1976d2',
  },
  statCardRed: {
    borderColor: '#ef5350',
  },
  statCardGreen: {
    borderColor: '#66bb6a',
  },
  statCardPurple: {
    borderColor: '#ab47bc',
  },
  statIcon: {
    marginBottom: 8,
  },
  statIconText: {
    fontSize: 32,
  },
  statValue: {
    fontSize: 28,
    fontWeight: '700',
    color: '#e1f5fe',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#90a4ae',
  },
  statSubLabel: {
    fontSize: 11,
    color: '#546e7a',
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#e1f5fe',
    marginBottom: 12,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: '#90a4ae',
    marginBottom: 16,
  },
  priceBreakdown: {
    backgroundColor: '#10293d',
    padding: 16,
    borderRadius: 12,
  },
  priceList: {
    gap: 12,
  },
  priceItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#1e3a52',
  },
  priceItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  priceDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  priceItemPrice: {
    fontSize: 16,
    fontWeight: '600',
    color: '#e1f5fe',
  },
  priceItemCount: {
    fontSize: 14,
    color: '#90a4ae',
  },
  timelineSection: {
    backgroundColor: '#10293d',
    padding: 16,
    borderRadius: 12,
  },
  timeline: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 2,
  },
  timelineSlot: {
    width: (width - 68) / 12,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 4,
  },
  timelineSlotPriced: {
    backgroundColor: '#66bb6a',
  },
  timelineSlotClosed: {
    backgroundColor: '#ef5350',
  },
  timelineSlotEmpty: {
    backgroundColor: '#263238',
  },
  timelineSlotLabel: {
    fontSize: 9,
    color: '#ffffff',
    fontWeight: '600',
  },
  comingSoonCard: {
    backgroundColor: '#10293d',
    padding: 20,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#ff9800',
    borderStyle: 'dashed',
  },
  comingSoonTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#ff9800',
    marginBottom: 12,
  },
  comingSoonText: {
    fontSize: 14,
    color: '#90a4ae',
    lineHeight: 22,
  },
  refreshButton: {
    backgroundColor: '#1976d2',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 20,
  },
  refreshButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  comingSoonContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 80,
  },
  comingSoonIcon: {
    fontSize: 80,
    marginBottom: 20,
  },
  comingSoonTitleLarge: {
    fontSize: 28,
    fontWeight: '700',
    color: '#e1f5fe',
    marginBottom: 12,
  },
  comingSoonDescription: {
    fontSize: 16,
    color: '#90a4ae',
    textAlign: 'center',
    paddingHorizontal: 40,
  },
});

export default SlotDashboardScreen;
