import React, { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, StyleSheet, ActivityIndicator, Dimensions, Modal, TextInput } from 'react-native';
import TouchableOpacity from '../components/common/TouchableOpacity';
import { useToast } from '../components/common/ToastProvider';
import AsyncStorage from '@react-native-async-storage/async-storage';
import SlotsService from '../services/slots';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';

const { width } = Dimensions.get('window');

type Mode = 'today' | 'week' | 'custom';

interface CategoryPricing {
  basePrice: string;
  selectedHours: number; // 1, 2, 3, 4...
  selectedMinutes: number; // 0, 30
  discounts: { [key: string]: string }; // discount % per duration (e.g., '1.0', '1.5', '2.0')
  finalPrices: { [key: string]: number }; // calculated final prices
}

interface DiscountConfig {
  offpeak: CategoryPricing;
  morning: CategoryPricing;
  afternoon: CategoryPricing;
  evening: CategoryPricing;
}

const SlotDashboardScreen: React.FC = () => {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const toast = useToast();
  const [mode, setMode] = useState<Mode>('today');
  const [loading, setLoading] = useState(true);
  const [rules, setRules] = useState<any[]>([]);
  const [layoutUnits, setLayoutUnits] = useState<any[]>([]);
  const [selectedSport, setSelectedSport] = useState<string>('all');
  const [sentSports, setSentSports] = useState<string[]>([]); // Sports that have been sent from CreateSlots
  
  // Discount modal state
  const [showDiscountModal, setShowDiscountModal] = useState(false);
  const [discountConfig, setDiscountConfig] = useState<DiscountConfig>({
    offpeak: { basePrice: '600', selectedHours: 1, selectedMinutes: 0, discounts: { '1.0': '0' }, finalPrices: { '1.0': 600 } },
    morning: { basePrice: '800', selectedHours: 1, selectedMinutes: 0, discounts: { '1.0': '0' }, finalPrices: { '1.0': 800 } },
    afternoon: { basePrice: '1000', selectedHours: 1, selectedMinutes: 0, discounts: { '1.0': '0' }, finalPrices: { '1.0': 1000 } },
    evening: { basePrice: '1200', selectedHours: 1, selectedMinutes: 0, discounts: { '1.0': '0' }, finalPrices: { '1.0': 1200 } },
  });
  const [savingDiscount, setSavingDiscount] = useState(false);
  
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
      
      console.log('[loadSentSports] Starting to load category prices...');
      
      // ALWAYS load prices from database first (actual prices from CreateSlots)
      const dbPrices = await loadCategoryPricesFromDB();
      
      console.log('[loadSentSports] DB prices returned:', dbPrices);
      
      // Then load saved discounts from AsyncStorage if exists
      const savedPricing = await AsyncStorage.getItem('categoryPricing');
      
      console.log('[loadSentSports] AsyncStorage categoryPricing:', savedPricing ? 'EXISTS' : 'NULL');
      
      if (savedPricing && dbPrices) {
        const saved = JSON.parse(savedPricing);
        // Merge: keep DB prices but use saved discounts
        setDiscountConfig(prev => ({
          offpeak: { 
            ...prev.offpeak, 
            discounts: saved.offpeak?.discounts || prev.offpeak.discounts,
            selectedHours: saved.offpeak?.selectedHours || prev.offpeak.selectedHours,
            selectedMinutes: saved.offpeak?.selectedMinutes || prev.offpeak.selectedMinutes,
            basePrice: dbPrices.offpeak ? String(dbPrices.offpeak) : prev.offpeak.basePrice,
            finalPrices: { ...prev.offpeak.finalPrices, '1.0': dbPrices.offpeak || prev.offpeak.finalPrices['1.0'] }
          },
          morning: { 
            ...prev.morning, 
            discounts: saved.morning?.discounts || prev.morning.discounts,
            selectedHours: saved.morning?.selectedHours || prev.morning.selectedHours,
            selectedMinutes: saved.morning?.selectedMinutes || prev.morning.selectedMinutes,
            basePrice: dbPrices.morning ? String(dbPrices.morning) : prev.morning.basePrice,
            finalPrices: { ...prev.morning.finalPrices, '1.0': dbPrices.morning || prev.morning.finalPrices['1.0'] }
          },
          afternoon: { 
            ...prev.afternoon, 
            discounts: saved.afternoon?.discounts || prev.afternoon.discounts,
            selectedHours: saved.afternoon?.selectedHours || prev.afternoon.selectedHours,
            selectedMinutes: saved.afternoon?.selectedMinutes || prev.afternoon.selectedMinutes,
            basePrice: dbPrices.afternoon ? String(dbPrices.afternoon) : prev.afternoon.basePrice,
            finalPrices: { ...prev.afternoon.finalPrices, '1.0': dbPrices.afternoon || prev.afternoon.finalPrices['1.0'] }
          },
          evening: { 
            ...prev.evening, 
            discounts: saved.evening?.discounts || prev.evening.discounts,
            selectedHours: saved.evening?.selectedHours || prev.evening.selectedHours,
            selectedMinutes: saved.evening?.selectedMinutes || prev.evening.selectedMinutes,
            basePrice: dbPrices.evening ? String(dbPrices.evening) : prev.evening.basePrice,
            finalPrices: { ...prev.evening.finalPrices, '1.0': dbPrices.evening || prev.evening.finalPrices['1.0'] }
          },
        }));
      }
    } catch (error) {
      console.error('Error loading sent sports:', error);
    }
  };

  // Load existing 1-hour prices from database by category
  const loadCategoryPricesFromDB = async () => {
    console.log('[loadCategoryPricesFromDB] CALLED - fetching prices from API for sport:', selectedSport);
    console.log('🔍 [DEBUG] API BASE URL:', require('../services/api').default.defaults.baseURL);
    console.log('🔍 [DEBUG] Full request URL: /owner/slots/category-prices?sport=' + selectedSport);
    try {
      const response = await SlotsService.getCategoryPrices(selectedSport);
      console.log('🔍 [DEBUG] Response status:', response.status);
      console.log('🔍 [DEBUG] Raw response data:', JSON.stringify(response.data, null, 2));
      console.log('[loadCategoryPricesFromDB] API response:', response.data);
      if (response.data?.categoryPrices) {
        const prices = response.data.categoryPrices;
        console.log('Loaded prices from DB:', JSON.stringify(prices, null, 2)); // Debug log
        
        // Return prices object to be used by caller
        return {
          offpeak: prices.offpeak,
          morning: prices.morning,
          afternoon: prices.afternoon,
          evening: prices.evening
        };
      }
      return null;
    } catch (error) {
      console.error('Error loading category prices from DB:', error);
      return null;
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
      console.log('📦 Units response:', unitsRes.data);
      if (unitsRes.data?.units) {
        console.log('🎯 Setting layoutUnits with', unitsRes.data.units.length, 'units');
        unitsRes.data.units.forEach((u: any) => {
          console.log('  Unit:', u.name, '| SportId:', u.sportId?.name || 'NO SPORT', '| Metadata:', u.metadata?.sport || 'none');
        });
        setLayoutUnits(unitsRes.data.units);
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
                    <TouchableOpacity 
                      key={idx} 
                      style={styles.priceItem}
                      onPress={() => {
                        // Find all rules with this price and show time ranges
                        const rules = priceRules.filter(r => r.price === price);
                        const timeInfo = rules.map(r => {
                          if (r.time_ranges?.length > 0) {
                            return r.time_ranges.map((tr: any) => `${tr.start}-${tr.end}`).join(', ');
                          }
                          return 'All day';
                        }).join(' | ');
                        toast?.show(`₹${price}/hr: ${timeInfo}`, { kind: 'info', duration: 4000 });
                      }}
                    >
                      <View style={styles.priceItemLeft}>
                        <View style={[styles.priceDot, { backgroundColor: getPriceColor(idx) }]} />
                        <Text style={styles.priceItemPrice}>₹{price}/hour</Text>
                      </View>
                      <Text style={styles.priceItemCount}>{count} rule{count > 1 ? 's' : ''}</Text>
                    </TouchableOpacity>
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
                
                // Determine background color based on price
                let bgColor = '#17364d'; // default empty
                if (status === 'closed') {
                  bgColor = '#ef5350'; // red for closed
                } else if (status === 'priced' && price > 0) {
                  // Different colors for different price ranges
                  const priceIndex = uniquePrices.indexOf(price);
                  bgColor = getPriceColor(priceIndex);
                }
                
                return (
                  <TouchableOpacity
                    key={idx}
                    style={[
                      styles.timelineSlot,
                      { backgroundColor: bgColor },
                    ]}
                    onPress={() => {
                      if (status === 'priced') {
                        toast?.show(`${timeStr}: ₹${price}/hr`, { kind: 'info' });
                      } else if (status === 'closed') {
                        toast?.show(`${timeStr}: Closed`, { kind: 'info' });
                      }
                    }}
                  >
                    {idx % 2 === 0 && (
                      <Text style={styles.timelineSlotLabel}>
                        {hour === 0 ? '12' : hour > 12 ? hour - 12 : hour}
                        {hour < 12 ? 'AM' : 'PM'}
                      </Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Discount Management */}
          <View style={styles.discountCard}>
            <Text style={styles.sectionTitle}>💰 Category Pricing & Discounts</Text>
            <Text style={styles.sectionSubtitle}>Set different prices for each time period</Text>
            
            <View style={styles.discountNote}>
              <Text style={styles.discountNoteText}>
                🌙 Off Peak: ₹{discountConfig.offpeak.finalPrices['1.0'] || discountConfig.offpeak.basePrice}/hr  |  ☀️ Morning: ₹{discountConfig.morning.finalPrices['1.0'] || discountConfig.morning.basePrice}/hr{' '}
              </Text>
              <Text style={styles.discountNoteText}>
                🌤️ Afternoon: ₹{discountConfig.afternoon.finalPrices['1.0'] || discountConfig.afternoon.basePrice}/hr  |  🌆 Evening: ₹{discountConfig.evening.finalPrices['1.0'] || discountConfig.evening.basePrice}/hr
              </Text>
            </View>
            
            <TouchableOpacity 
              style={styles.discountButton}
              onPress={() => setShowDiscountModal(true)}
            >
              <Text style={styles.discountButtonText}>⚙️ Configure Pricing</Text>
            </TouchableOpacity>
          </View>

          {/* Booked Slots - Placeholder */}
          <View style={styles.bookedCard}>
            <Text style={styles.sectionTitle}>📅 Booked Slots</Text>
            <Text style={styles.sectionSubtitle}>User bookings will appear here</Text>
            <View style={styles.emptyBookings}>
              <Text style={styles.emptyBookingsText}>🏀 No bookings yet for today</Text>
              <Text style={styles.emptyBookingsSubtext}>
                When users book slots, they'll be highlighted in the timeline above
              </Text>
            </View>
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

      {/* Discount Configuration Modal */}
      <Modal
        visible={showDiscountModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowDiscountModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.modalTitle}>💰 Configure Category Pricing</Text>
              <Text style={styles.modalSubtitle}>Set base price and discount for each time period</Text>

              {/* Off Peak */}
              {renderCategoryInput('offpeak', '🌙 Off Peak', '1 AM - 6 AM')}

              {/* Morning */}
              {renderCategoryInput('morning', '☀️ Morning', '6 AM - 12 PM')}

              {/* Afternoon */}
              {renderCategoryInput('afternoon', '🌤️ Afternoon', '12 PM - 6 PM')}

              {/* Evening */}
              {renderCategoryInput('evening', '🌆 Evening', '6 PM - 12 AM')}

              {/* Action Buttons */}
              <View style={styles.modalActions}>
                <TouchableOpacity 
                  style={styles.modalCancelButton}
                  onPress={() => setShowDiscountModal(false)}
                  disabled={savingDiscount}
                >
                  <Text style={styles.modalCancelButtonText}>Cancel</Text>
                </TouchableOpacity>
                
                <TouchableOpacity 
                  style={[styles.modalSaveButton, savingDiscount && styles.modalButtonDisabled]}
                  onPress={handleSaveDiscount}
                  disabled={savingDiscount}
                >
                  {savingDiscount ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Text style={styles.modalSaveButtonText}>Save & Apply</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );

  // Helper function to render category input
  function renderCategoryInput(key: keyof DiscountConfig, label: string, timeRange: string) {
    const category = discountConfig[key];
    const hours = category.selectedHours;
    const minutes = category.selectedMinutes;
    const durationKey = `${hours}.${minutes === 30 ? '5' : '0'}`; // 1.0, 1.5, 2.0, etc.
    const totalHours = hours + (minutes / 60); // 1, 1.5, 2, etc.
    const discount = category.discounts[durationKey] || '0';
    const finalPrice = category.finalPrices[durationKey] || 0;
    
    const updateHours = (newHours: number) => {
      const newConfig = { ...discountConfig };
      newConfig[key] = { ...newConfig[key], selectedHours: newHours };
      
      const newDurationKey = `${newHours}.${minutes === 30 ? '5' : '0'}`;
      const newTotalHours = newHours + (minutes / 60);
      
      // Initialize discount if not exists
      if (!newConfig[key].discounts[newDurationKey]) {
        newConfig[key].discounts[newDurationKey] = '0';
      }
      
      // Recalculate final price
      const base = parseFloat(newConfig[key].basePrice) || 0;
      const disc = parseFloat(newConfig[key].discounts[newDurationKey]) || 0;
      newConfig[key].finalPrices[newDurationKey] = Math.round((base * newTotalHours) - ((base * newTotalHours) * disc / 100));
      
      setDiscountConfig(newConfig);
    };
    
    const updateMinutes = (newMinutes: number) => {
      const newConfig = { ...discountConfig };
      newConfig[key] = { ...newConfig[key], selectedMinutes: newMinutes };
      
      const newDurationKey = `${hours}.${newMinutes === 30 ? '5' : '0'}`;
      const newTotalHours = hours + (newMinutes / 60);
      
      // Initialize discount if not exists
      if (!newConfig[key].discounts[newDurationKey]) {
        newConfig[key].discounts[newDurationKey] = '0';
      }
      
      // Recalculate final price
      const base = parseFloat(newConfig[key].basePrice) || 0;
      const disc = parseFloat(newConfig[key].discounts[newDurationKey]) || 0;
      newConfig[key].finalPrices[newDurationKey] = Math.round((base * newTotalHours) - ((base * newTotalHours) * disc / 100));
      
      setDiscountConfig(newConfig);
    };
    
    const updateDiscount = (value: string) => {
      const newConfig = { ...discountConfig };
      newConfig[key].discounts[durationKey] = value;
      
      // Recalculate final price
      const base = parseFloat(newConfig[key].basePrice) || 0;
      const disc = parseFloat(value) || 0;
      newConfig[key].finalPrices[durationKey] = Math.round((base * totalHours) - ((base * totalHours) * disc / 100));
      
      setDiscountConfig(newConfig);
    };

    return (
      <View key={key} style={styles.categoryCard}>
        <Text style={styles.categoryLabel}>{label}</Text>
        <Text style={styles.categoryTime}>{timeRange}</Text>
        
        <View style={styles.categoryInputRow}>
          <View style={styles.categoryInputGroup}>
            <Text style={styles.inputLabel}>Base Price (1 hr)</Text>
            <View style={[styles.categoryInput, { backgroundColor: '#0d1c2b', opacity: 0.6 }]}>
              <Text style={{ color: '#90a4ae', fontSize: 16, paddingVertical: 2 }}>₹{category.basePrice}</Text>
            </View>
          </View>
          
          <View style={styles.categoryInputGroup}>
            <Text style={styles.inputLabel}>Hours</Text>
            <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
              {[1, 2, 3, 4, 5, 6].map(h => (
                <TouchableOpacity
                  key={h}
                  onPress={() => updateHours(h)}
                  style={[
                    styles.durationChip,
                    hours === h && styles.durationChipActive
                  ]}
                >
                  <Text style={[
                    styles.durationChipText,
                    hours === h && styles.durationChipTextActive
                  ]}>{h}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          
          <View style={styles.categoryInputGroup}>
            <Text style={styles.inputLabel}>Min</Text>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {[0, 30].map(m => (
                <TouchableOpacity
                  key={m}
                  onPress={() => updateMinutes(m)}
                  style={[
                    styles.durationChip,
                    minutes === m && styles.durationChipActive
                  ]}
                >
                  <Text style={[
                    styles.durationChipText,
                    minutes === m && styles.durationChipTextActive
                  ]}>{m}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
        
        <View style={styles.categoryInputRow}>
          <View style={styles.categoryInputGroup}>
            <Text style={styles.inputLabel}>Discount ({totalHours}h)</Text>
            <TextInput
              style={styles.categoryInput}
              value={discount}
              onChangeText={updateDiscount}
              keyboardType="numeric"
              placeholder="0"
              placeholderTextColor="#5a7a94"
            />
          </View>
          
          <View style={styles.categoryInputGroup}>
            <Text style={styles.inputLabel}>Final Price</Text>
            <View style={[styles.categoryInput, { backgroundColor: '#0d1c2b', opacity: 0.8 }]}>
              <Text style={{ color: '#4caf50', fontSize: 16, fontWeight: '600', paddingVertical: 2 }}>₹{finalPrice}</Text>
            </View>
          </View>
        </View>
      </View>
    );
  }

  // Handler to save discount configuration
  async function handleSaveDiscount() {
    try {
      setSavingDiscount(true);
      
      // Save to AsyncStorage
      await AsyncStorage.setItem('categoryPricing', JSON.stringify(discountConfig));
      
      // Send to backend
      await SlotsService.saveCategoryDiscounts(discountConfig);
      
      toast.show('✅ Pricing updated successfully!', { kind: 'success' });
      setShowDiscountModal(false);
      
      // Reload dashboard to reflect changes
      await loadData();
    } catch (error) {
      console.error('Error saving discount config:', error);
      toast.show('❌ Failed to save pricing', { kind: 'error' });
    } finally {
      setSavingDiscount(false);
    }
  }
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
  discountCard: {
    backgroundColor: '#10293d',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#275372',
  },
  discountNote: {
    backgroundColor: '#0a1929',
    borderRadius: 8,
    padding: 12,
    marginVertical: 12,
    borderLeftWidth: 3,
    borderLeftColor: '#1976d2',
  },
  discountNoteText: {
    color: '#90a4ae',
    fontSize: 13,
    lineHeight: 18,
  },
  discountButton: {
    backgroundColor: '#1976d2',
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  discountButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  bookedCard: {
    backgroundColor: '#10293d',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#275372',
  },
  emptyBookings: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  emptyBookingsText: {
    color: '#e1f5fe',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  emptyBookingsSubtext: {
    color: '#90a4ae',
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: 16,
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
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#0d1c2b',
    borderRadius: 16,
    padding: 24,
    width: '100%',
    maxHeight: '90%',
    borderWidth: 1,
    borderColor: '#1d3c56',
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#e1f5fe',
    marginBottom: 8,
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#90a4ae',
    marginBottom: 24,
    textAlign: 'center',
  },
  categoryCard: {
    backgroundColor: '#10293d',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#1e3a52',
  },
  categoryLabel: {
    fontSize: 18,
    fontWeight: '600',
    color: '#e1f5fe',
    marginBottom: 4,
  },
  categoryTime: {
    fontSize: 13,
    color: '#90a4ae',
    marginBottom: 12,
  },
  categoryInputRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  categoryInputGroup: {
    flex: 1,
  },
  inputLabel: {
    fontSize: 12,
    color: '#90a4ae',
    marginBottom: 6,
    fontWeight: '500',
  },
  categoryInput: {
    backgroundColor: '#17364d',
    borderWidth: 1,
    borderColor: '#275372',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: '#e1f5fe',
  },
  durationChip: {
    backgroundColor: '#17364d',
    borderWidth: 1,
    borderColor: '#275372',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    minWidth: 40,
    alignItems: 'center',
  },
  durationChipActive: {
    backgroundColor: '#1976d2',
    borderColor: '#1976d2',
  },
  durationChipText: {
    fontSize: 14,
    color: '#90a4ae',
    fontWeight: '500',
  },
  durationChipTextActive: {
    color: '#fff',
    fontWeight: '600',
  },
  categoryFinalPrice: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#17364d',
    padding: 12,
    borderRadius: 8,
    marginTop: 4,
  },
  finalPriceLabel: {
    fontSize: 14,
    color: '#90a4ae',
    fontWeight: '500',
  },
  finalPriceValue: {
    fontSize: 18,
    color: '#4caf50',
    fontWeight: '700',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 24,
  },
  modalCancelButton: {
    flex: 1,
    backgroundColor: '#17364d',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#275372',
  },
  modalCancelButtonText: {
    color: '#90a4ae',
    fontSize: 16,
    fontWeight: '600',
  },
  modalSaveButton: {
    flex: 1,
    backgroundColor: '#1976d2',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  modalSaveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  modalButtonDisabled: {
    opacity: 0.6,
  },
});

export default SlotDashboardScreen;
