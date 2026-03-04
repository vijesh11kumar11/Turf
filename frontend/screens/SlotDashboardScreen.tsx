import React, { useState, useEffect, useRef } from 'react';
import { View, Text, ScrollView, StyleSheet, ActivityIndicator, Dimensions, Modal, TextInput } from 'react-native';
import TouchableOpacity from '../components/common/TouchableOpacity';
import { useToast } from '../components/common/ToastProvider';
import AsyncStorage from '@react-native-async-storage/async-storage';
import SlotsService from '../services/slots';
import WeekDashboardPanel from '../components/dashboard/WeekDashboardPanel';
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
  finalPrices: { [key: string]: number | string }; // calculated final prices (string for empty input)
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
  const [slots, setSlots] = useState<any[]>([]); // Changed from rules to slots
  const [layoutUnits, setLayoutUnits] = useState<any[]>([]);
  const [selectedSport, setSelectedSport] = useState<string>('all');
  const [sentSports, setSentSports] = useState<string[]>([]); // Sports that have been sent from CreateSlots
  
  // Discount modal state
  const [showDiscountModal, setShowDiscountModal] = useState(false);
  const [discountConfig, setDiscountConfig] = useState<DiscountConfig>({
    offpeak: { basePrice: '0', selectedHours: 2, selectedMinutes: 0, discounts: {}, finalPrices: {} },
    morning: { basePrice: '0', selectedHours: 2, selectedMinutes: 0, discounts: {}, finalPrices: {} },
    afternoon: { basePrice: '0', selectedHours: 2, selectedMinutes: 0, discounts: {}, finalPrices: {} },
    evening: { basePrice: '0', selectedHours: 2, selectedMinutes: 0, discounts: {}, finalPrices: {} },
  });
  const [categoryStatus, setCategoryStatus] = useState<{ [key: string]: string }>({
    offpeak: 'available',
    morning: 'available',
    afternoon: 'available',
    evening: 'available'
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

  // Reload category prices when selected sport changes
  React.useEffect(() => {
    const reloadPricesForSport = async () => {
      if (!selectedSport) return;
      
      console.log(`🔄 [SlotDashboard] Sport changed to: ${selectedSport}, reloading category prices...`);
      
      try {
        // Reload prices from database for the selected sport
        const dbPrices = await loadCategoryPricesFromDB();
        
        if (dbPrices) {
          console.log(`✅ [SlotDashboard] Loaded prices for ${selectedSport}:`, dbPrices);
          
          // Update category status
          if (dbPrices.status) {
            setCategoryStatus(dbPrices.status);
          }
          
          // Load sport-specific discounts from AsyncStorage
          const sportKey = `categoryPricing_${selectedSport}`;
          const savedPricingRaw = await AsyncStorage.getItem(sportKey);
          const savedPricing = savedPricingRaw ? JSON.parse(savedPricingRaw) : null;
          
          console.log(`📦 [SlotDashboard] Loaded discounts for ${selectedSport}:`, savedPricing ? 'EXISTS' : 'NULL');
          
          // IMPORTANT: Reset discounts and finalPrices for new sport, only keep if we have saved data
          setDiscountConfig({
            offpeak: { 
              basePrice: dbPrices.offpeak ? String(dbPrices.offpeak) : '0',
              selectedHours: savedPricing?.offpeak?.selectedHours || 2,
              selectedMinutes: savedPricing?.offpeak?.selectedMinutes || 0,
              discounts: savedPricing?.offpeak?.discounts || {},
              finalPrices: savedPricing?.offpeak?.finalPrices || {}
            },
            morning: { 
              basePrice: dbPrices.morning ? String(dbPrices.morning) : '0',
              selectedHours: savedPricing?.morning?.selectedHours || 2,
              selectedMinutes: savedPricing?.morning?.selectedMinutes || 0,
              discounts: savedPricing?.morning?.discounts || {},
              finalPrices: savedPricing?.morning?.finalPrices || {}
            },
            afternoon: { 
              basePrice: dbPrices.afternoon ? String(dbPrices.afternoon) : '0',
              selectedHours: savedPricing?.afternoon?.selectedHours || 2,
              selectedMinutes: savedPricing?.afternoon?.selectedMinutes || 0,
              discounts: savedPricing?.afternoon?.discounts || {},
              finalPrices: savedPricing?.afternoon?.finalPrices || {}
            },
            evening: { 
              basePrice: dbPrices.evening ? String(dbPrices.evening) : '0',
              selectedHours: savedPricing?.evening?.selectedHours || 2,
              selectedMinutes: savedPricing?.evening?.selectedMinutes || 0,
              discounts: savedPricing?.evening?.discounts || {},
              finalPrices: savedPricing?.evening?.finalPrices || {}
            }
          });
        }
      } catch (error) {
        console.error('Error reloading prices for sport:', error);
      }
    };
    
    reloadPricesForSport();
  }, [selectedSport]);

  const loadSentSports = async () => {
    try {
      const sentSport = await AsyncStorage.getItem('dashboardSentSport');
      if (sentSport) {
        setSentSports([sentSport]);
        setSelectedSport(sentSport); // Auto-select the sent sport
        // Note: Discount config will be loaded by the useEffect that watches selectedSport
      }
      
      console.log('[loadSentSports] Starting to load category prices...');
      
      // ALWAYS load prices from database first (actual prices from CreateSlots)
      const dbPrices = await loadCategoryPricesFromDB();
      
      console.log('[loadSentSports] DB prices returned:', dbPrices);
      
      if (dbPrices) {
        // Update category status
        if (dbPrices.status) {
          setCategoryStatus(dbPrices.status);
        }
        
        // Load sport-specific discounts from AsyncStorage
        const currentSport = sentSport || selectedSport || 'all';
        const sportKey = `categoryPricing_${currentSport}`;
        const savedPricingRaw = await AsyncStorage.getItem(sportKey);
        
        console.log('[loadSentSports] Loading discounts for sport:', currentSport);
        console.log('[loadSentSports] AsyncStorage key:', sportKey, savedPricingRaw ? 'EXISTS' : 'NULL');
        
        if (savedPricingRaw) {
          const saved = JSON.parse(savedPricingRaw);
          // Merge: keep DB prices but use saved discounts for >1 hour (sport-specific)
          setDiscountConfig({
            offpeak: { 
              basePrice: dbPrices.offpeak ? String(dbPrices.offpeak) : '0',
              discounts: saved.offpeak?.discounts || {},
              selectedHours: saved.offpeak?.selectedHours || 2,
              selectedMinutes: saved.offpeak?.selectedMinutes || 0,
              finalPrices: saved.offpeak?.finalPrices || {}
            },
            morning: { 
              basePrice: dbPrices.morning ? String(dbPrices.morning) : '0',
              discounts: saved.morning?.discounts || {},
              selectedHours: saved.morning?.selectedHours || 2,
              selectedMinutes: saved.morning?.selectedMinutes || 0,
              finalPrices: saved.morning?.finalPrices || {}
            },
            afternoon: { 
              basePrice: dbPrices.afternoon ? String(dbPrices.afternoon) : '0',
              discounts: saved.afternoon?.discounts || {},
              selectedHours: saved.afternoon?.selectedHours || 2,
              selectedMinutes: saved.afternoon?.selectedMinutes || 0,
              finalPrices: saved.afternoon?.finalPrices || {}
            },
            evening: { 
              basePrice: dbPrices.evening ? String(dbPrices.evening) : '0',
              discounts: saved.evening?.discounts || {},
              selectedHours: saved.evening?.selectedHours || 2,
              selectedMinutes: saved.evening?.selectedMinutes || 0,
              finalPrices: saved.evening?.finalPrices || {}
            },
          });
        } else {
          // No saved discounts for this sport, reset to clean state with DB prices only
          setDiscountConfig({
            offpeak: { basePrice: dbPrices.offpeak ? String(dbPrices.offpeak) : '0', selectedHours: 2, selectedMinutes: 0, discounts: {}, finalPrices: {} },
            morning: { basePrice: dbPrices.morning ? String(dbPrices.morning) : '0', selectedHours: 2, selectedMinutes: 0, discounts: {}, finalPrices: {} },
            afternoon: { basePrice: dbPrices.afternoon ? String(dbPrices.afternoon) : '0', selectedHours: 2, selectedMinutes: 0, discounts: {}, finalPrices: {} },
            evening: { basePrice: dbPrices.evening ? String(dbPrices.evening) : '0', selectedHours: 2, selectedMinutes: 0, discounts: {}, finalPrices: {} },
          });
        }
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
        const status = response.data.categoryStatus || {};
        console.log('Loaded prices from DB:', JSON.stringify(prices, null, 2));
        console.log('Category status:', JSON.stringify(status, null, 2));
        
        // Return prices and status object to be used by caller
        return {
          offpeak: prices.offpeak,
          morning: prices.morning,
          afternoon: prices.afternoon,
          evening: prices.evening,
          status: {
            offpeak: status.offpeak || 'available',
            morning: status.morning || 'available',
            afternoon: status.afternoon || 'available',
            evening: status.evening || 'available'
          }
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
      console.log('🔄 [SlotDashboard] Loading slots...');
      setLoading(true);
      
      // Run cleanup checks before loading data
      let cleanupHappened = false;
      try {
        // Today mode cleanup
        const todayCleanupRes = await SlotsService.checkTodayCleanup();
        if (todayCleanupRes.data?.deleted > 0) {
          await AsyncStorage.removeItem('dashboardSentSport');
          console.log(`Cleanup: ${todayCleanupRes.data.deleted} old Today rules archived`);
          cleanupHappened = true;
        }
        
        // Week mode cleanup (delete past week rules)
        const weekCleanupRes = await SlotsService.checkWeekCleanup();
        if (weekCleanupRes.data?.deletedRules > 0) {
          console.log(`Cleanup: ${weekCleanupRes.data.deletedRules} past Week rules deleted`);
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
      
      // Load actual Slot documents for today (production-ready)
      console.log('\n🔵 ========== LOADING DASHBOARD DATA ==========');
      console.log('📅 Date:', todayISO);
      console.log('🔍 API Call: GET /owner/slots?date=' + todayISO);
      
      // Check auth token
      const token = await AsyncStorage.getItem('authToken');
      const userRole = await AsyncStorage.getItem('userRole');
      console.log('🔑 Auth Status:');
      console.log('  Token exists:', token ? 'YES (' + token.substring(0, 20) + '...)' : 'NO');
      console.log('  User role:', userRole || 'UNKNOWN');
      
      const slotsRes = await SlotsService.listSlots({ date: todayISO });
      
      console.log('\n📊 RAW API RESPONSE:');
      console.log('  Success:', slotsRes.data?.success);
      console.log('  Total Slots:', slotsRes.data?.slots?.length || 0);
      
      if (slotsRes.data?.slots) {
        const loadedSlots = slotsRes.data.slots;
        
        // Detailed breakdown
        console.log('\n📋 SLOT BREAKDOWN:');
        const bySport: Record<string, any> = {};
        loadedSlots.forEach((s: any) => {
          const sport = s.metadata?.sport || s.sportType || 'unknown';
          if (!bySport[sport]) {
            bySport[sport] = { total: 0, available: 0, booked: 0, closed: 0, reserved: 0 };
          }
          bySport[sport].total++;
          if (s.status === 'available') bySport[sport].available++;
          if (s.status === 'booked') bySport[sport].booked++;
          if (s.status === 'closed') bySport[sport].closed++;
          if (s.status === 'reserved') bySport[sport].reserved++;
        });
        
        Object.keys(bySport).forEach(sport => {
          const stats = bySport[sport];
          console.log(`  ${sport}:`, 
            `${stats.total} total`,
            `(${stats.available} available,`,
            `${stats.booked} booked,`,
            `${stats.closed} closed,`,
            `${stats.reserved} reserved)`
          );
        });
        
        // Sample slots
        console.log('\n🔍 SAMPLE SLOTS (first 3):');
        loadedSlots.slice(0, 3).forEach((s: any, i: number) => {
          const time = new Date(s.startTime).toLocaleTimeString();
          console.log(`  ${i + 1}. ${s.metadata?.sport || s.sportType} - ${time} - ₹${s.price} - ${s.status}`);
        });
        
        setSlots(loadedSlots);
        console.log('\n✅ Slots stored in state:', loadedSlots.length);
      } else {
        console.log('\n❌ No slots data in response!');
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
      
    } catch (error: any) {
      console.error('\n❌ ========== ERROR LOADING DASHBOARD ==========');
      console.error('Error type:', error.constructor.name);
      console.error('Error message:', error.message);
      if (error.response) {
        console.error('API Response Status:', error.response.status);
        console.error('API Response Data:', JSON.stringify(error.response.data, null, 2));
      }
      if (error.request) {
        console.error('Request made but no response');
      }
      toast?.show('Error loading dashboard', { kind: 'error' });
    } finally {
      setLoading(false);
    }
  };

  // Filter slots for today (actual slot documents, not rules)
  const todaySlots = React.useMemo(() => {
    console.log('\n🔵 ========== FILTERING SLOTS ==========');
    console.log('📊 Total slots in state:', slots.length);
    console.log('🎯 Selected sport filter:', selectedSport);
    
    const filtered = slots.filter(s => {
      // Slots are already filtered by date from backend query
      // Just need to filter by sport
      if (selectedSport !== 'all') {
        const slotSport = s.metadata?.sport?.toLowerCase() || s.sportType?.toLowerCase() || 'football';
        if (slotSport !== selectedSport.toLowerCase()) return false;
      }
      
      return true;
    });
    
    console.log('✅ Filtered slots:', filtered.length);
    console.log('📋 Breakdown by status:');
    console.log('  Available:', filtered.filter(s => s.status === 'available').length);
    console.log('  Booked:', filtered.filter(s => s.status === 'booked').length);
    console.log('  Closed:', filtered.filter(s => s.status === 'closed').length);
    console.log('  Reserved:', filtered.filter(s => s.status === 'reserved').length);
    
    return filtered;
  }, [slots, selectedSport]);

  // Calculate statistics from actual slot documents (PRODUCTION-READY)
  const availableSlots = React.useMemo(() => {
    const result = todaySlots.filter(s => s.status === 'available' && s.price > 0);
    console.log('\n🔵 ========== CALCULATING STATS ==========');
    console.log('💰 Available (priced) slots:', result.length);
    return result;
  }, [todaySlots]);
  
  const bookedSlots = React.useMemo(() => {
    const result = todaySlots.filter(s => s.status === 'booked');
    console.log('📅 Booked slots:', result.length);
    return result;
  }, [todaySlots]);
  
  const closedSlots = React.useMemo(() => {
    const result = todaySlots.filter(s => s.status === 'closed');
    console.log('🚫 Closed slots:', result.length);
    return result;
  }, [todaySlots]);
  
  const pricedSlotCount = availableSlots.length + bookedSlots.length; // Total priced (available + booked)
  const closedSlotCount = closedSlots.length;
  const bookedSlotCount = bookedSlots.length;
  
  console.log('\n📊 FINAL STATS FOR DISPLAY:');
  console.log('  Total Priced (available + booked):', pricedSlotCount);
  console.log('  Closed:', closedSlotCount);
  console.log('  Booked:', bookedSlotCount);

  // Get unique prices from all priced slots
  const allPricedSlots = [...availableSlots, ...bookedSlots];
  const uniquePrices = [...new Set(allPricedSlots.map(s => s.price))].filter(p => p > 0).sort((a, b) => a - b);
  const avgPrice = uniquePrices.length > 0 
    ? Math.round(uniquePrices.reduce((sum, p) => sum + p, 0) / uniquePrices.length) 
    : 0;
  
  // Count rules by price (for price breakdown display)
  const priceRuleCounts = uniquePrices.reduce((acc, price) => {
    acc[price] = allPricedSlots.filter(s => s.price === price).length;
    return acc;
  }, {} as Record<number, number>);

  // Get ALL sports from manage sports (layoutUnits) - always show all available sports
  const availableSports = React.useMemo(() => {
    // Always show all sports from units (manage sports), not just sports with slots
    if (Array.isArray(layoutUnits) && layoutUnits.length > 0) {
      const sportsFromUnits = [...new Set(layoutUnits.map(u => {
        const sport = u.sportId?.name || u.metadata?.sport || 'football';
        return sport.toLowerCase();
      }))];
      
      console.log('Available sports from manage sports (units):', sportsFromUnits);
      return sportsFromUnits;
    }
    
    // Fallback: if no units, show sports from existing slots
    const sportsFromSlots = [...new Set(todaySlots.map(s => {
      const sport = s.metadata?.sport?.toLowerCase() || s.sportType?.toLowerCase() || 'football';
      return sport;
    }))];
    
    console.log('Fallback: Available sports from slots:', sportsFromSlots);
    return sportsFromSlots.length > 0 ? sportsFromSlots : ['football'];
  }, [layoutUnits, todaySlots]);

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

          {/* Empty State - Show when no slots exist for today */}
          {todaySlots.length === 0 && (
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

          {/* Stats Cards - Only show if we have slots */}
          {todaySlots.length > 0 && (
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
                <Text style={styles.statIconText}>📅</Text>
              </View>
              <Text style={styles.statValue}>{bookedSlotCount}</Text>
              <Text style={styles.statLabel}>Booked Slots</Text>
              <Text style={styles.statSubLabel}>By users</Text>
            </View>
          </View>

          {/* Price Breakdown */}
          {uniquePrices.length > 0 && (
            <View style={styles.priceBreakdown}>
              <Text style={styles.sectionTitle}>Price Breakdown</Text>
              <View style={styles.priceList}>
                {uniquePrices.map((price, idx) => {
                  const count = priceRuleCounts[price] || 0;
                  const slotsWithPrice = allPricedSlots.filter(s => s.price === price);
                  const availableCount = slotsWithPrice.filter(s => s.status === 'available').length;
                  const bookedCount = slotsWithPrice.filter(s => s.status === 'booked').length;
                  
                  return (
                    <TouchableOpacity 
                      key={idx} 
                      style={styles.priceItem}
                      onPress={() => {
                        toast?.show(
                          `₹${price}/hr: ${count} slots (${availableCount} available, ${bookedCount} booked)`, 
                          { kind: 'info', duration: 4000 }
                        );
                      }}
                    >
                      <View style={styles.priceItemLeft}>
                        <View style={[styles.priceDot, { backgroundColor: getPriceColor(idx) }]} />
                        <Text style={styles.priceItemPrice}>₹{price}/hour</Text>
                      </View>
                      <Text style={styles.priceItemCount}>{count} slot{count > 1 ? 's' : ''}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          {/* Timeline Visual */}
          <View style={styles.timelineSection}>
            <Text style={styles.sectionTitle}>24-Hour Timeline</Text>
            <Text style={styles.sectionSubtitle}>Green = Available | Purple = Booked | Red = Closed | Gray = Not Set</Text>
            
            <View style={styles.timeline}>
              {Array.from({ length: 48 }, (_, idx) => {
                const hour = Math.floor(idx / 2);
                const minute = (idx % 2) * 30;
                const timeStr = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
                
                // Find actual slot for this time from slot documents
                const slot = todaySlots.find(s => {
                  const slotDate = new Date(s.startTime);
                  const slotHour = slotDate.getHours();
                  const slotMinute = slotDate.getMinutes();
                  return slotHour === hour && slotMinute === minute;
                });
                
                // Determine status and price from actual slot
                let status = 'empty';
                let price = 0;
                
                if (slot) {
                  status = slot.status; // 'available', 'booked', 'closed', 'reserved'
                  price = slot.price || 0;
                }
                
                // Determine background color based on ACTUAL STATUS
                let bgColor = '#17364d'; // default empty (gray)
                if (slot) {
                  if (slot.status === 'booked') {
                    bgColor = '#9c27b0'; // purple for booked
                  } else if (slot.status === 'closed') {
                    bgColor = '#ef5350'; // red for closed
                  } else if (slot.status === 'available' && slot.price > 0) {
                    // Different colors for different price ranges
                    const priceIndex = uniquePrices.indexOf(slot.price);
                    bgColor = getPriceColor(priceIndex);
                  } else if (slot.status === 'reserved') {
                    bgColor = '#ff9800'; // orange for reserved (pending payment)
                  }
                }
                
                return (
                  <TouchableOpacity
                    key={idx}
                    style={[
                      styles.timelineSlot,
                      { backgroundColor: bgColor },
                    ]}
                    onPress={() => {
                      if (slot) {
                        if (slot.status === 'booked') {
                          toast?.show(`${timeStr}: Booked - ₹${price}/hr`, { kind: 'info' });
                        } else if (slot.status === 'available') {
                          toast?.show(`${timeStr}: Available - ₹${price}/hr`, { kind: 'info' });
                        } else if (slot.status === 'closed') {
                          toast?.show(`${timeStr}: Closed`, { kind: 'info' });
                        } else if (slot.status === 'reserved') {
                          toast?.show(`${timeStr}: Reserved - ₹${price}/hr`, { kind: 'info' });
                        }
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
            <Text style={styles.sectionSubtitle}>Set multi-hour discount prices for each time period</Text>
            
            <View style={styles.discountNote}>
              <Text style={styles.discountNoteText}>
                🌙 Off Peak: {categoryStatus.offpeak === 'closed' ? 'CLOSED' : `₹${discountConfig.offpeak.basePrice}/hr`}  |  ☀️ Morning: {categoryStatus.morning === 'closed' ? 'CLOSED' : `₹${discountConfig.morning.basePrice}/hr`}
              </Text>
              <Text style={styles.discountNoteText}>
                🌤️ Afternoon: {categoryStatus.afternoon === 'closed' ? 'CLOSED' : `₹${discountConfig.afternoon.basePrice}/hr`}  |  🌆 Evening: {categoryStatus.evening === 'closed' ? 'CLOSED' : `₹${discountConfig.evening.basePrice}/hr`}
              </Text>
            </View>
            
            <TouchableOpacity 
              style={styles.discountButton}
              onPress={() => setShowDiscountModal(true)}
            >
              <Text style={styles.discountButtonText}>⚙️ Configure Pricing</Text>
            </TouchableOpacity>
          </View>

          {/* Booked Slots - Real Data */}
          <View style={styles.bookedCard}>
            <Text style={styles.sectionTitle}>📅 Booked Slots</Text>
            <Text style={styles.sectionSubtitle}>
              {bookedSlots.length > 0 
                ? `${bookedSlots.length} slot${bookedSlots.length > 1 ? 's' : ''} booked by users` 
                : 'User bookings will appear here'}
            </Text>
            {bookedSlots.length > 0 ? (
              <View style={styles.bookingsList}>
                {bookedSlots.slice(0, 5).map((slot, idx) => {
                  const startTime = new Date(slot.startTime);
                  const timeStr = startTime.toLocaleTimeString('en-US', { 
                    hour: 'numeric', 
                    minute: '2-digit',
                    hour12: true 
                  });
                  return (
                    <View key={slot._id || idx} style={styles.bookingItem}>
                      <Text style={styles.bookingTime}>🕐 {timeStr}</Text>
                      <Text style={styles.bookingPrice}>₹{slot.price}</Text>
                    </View>
                  );
                })}
                {bookedSlots.length > 5 && (
                  <Text style={styles.bookingsMore}>
                    +{bookedSlots.length - 5} more bookings
                  </Text>
                )}
              </View>
            ) : (
              <View style={styles.emptyBookings}>
                <Text style={styles.emptyBookingsText}>🏀 No bookings yet for today</Text>
                <Text style={styles.emptyBookingsSubtext}>
                  When users book slots, they'll be highlighted in purple on the timeline
                </Text>
              </View>
            )}
          </View>
          </>
          )}

          {/* Refresh Button */}
          <TouchableOpacity style={styles.refreshButton} onPress={loadData}>
            <Text style={styles.refreshButtonText}>🔄 Refresh Dashboard</Text>
          </TouchableOpacity>
        </View>
      ) : mode === 'week' ? (
        <WeekDashboardPanel
          layoutUnits={layoutUnits}
          selectedSport={selectedSport}
          setSelectedSport={setSelectedSport}
          availableSports={availableSports}
        />
      ) : (
        <View style={styles.comingSoonContainer}>
          <Text style={styles.comingSoonIcon}>🚧</Text>
          <Text style={styles.comingSoonTitleLarge}>Custom Mode</Text>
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
              <Text style={styles.modalTitle}>💰 Multi-Hour Discount Pricing</Text>
              <Text style={styles.modalSubtitle}>Set discounted prices for bookings longer than 1 hour. Base prices (1hr) are set in Create Slots.</Text>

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
    const isClosed = categoryStatus[key] === 'closed';
    const category = discountConfig[key];
    const basePrice = parseFloat(category.basePrice) || 0;
    const hours = category.selectedHours;
    const minutes = category.selectedMinutes;
    const durationKey = `${hours}.${minutes === 30 ? '5' : '0'}`; // 2.0, 2.5, 3.0, etc.
    const totalHours = hours + (minutes / 60); // 2, 2.5, 3, etc.
    
    // Calculate auto price (no discount)
    const autoPrice = Math.round(basePrice * totalHours);
    
    // Get saved final price for this duration
    // Use undefined check (not falsy) so user can type 0 or empty
    const savedPrice = category.finalPrices[durationKey];
    const finalPrice = savedPrice !== undefined ? savedPrice : autoPrice;
    
    // If category is closed, show disabled state
    if (isClosed) {
      return (
        <View key={key} style={[styles.categoryCard, { opacity: 0.5 }]}>
          <Text style={styles.categoryLabel}>{label}</Text>
          <Text style={styles.categoryTime}>{timeRange}</Text>
          <View style={[styles.categoryInput, { backgroundColor: '#ef5350', alignItems: 'center', justifyContent: 'center', paddingVertical: 16 }]}>
            <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700' }}>🚫 CLOSED</Text>
            <Text style={{ color: '#ffcdd2', fontSize: 12, marginTop: 4 }}>This time period is not available</Text>
          </View>
        </View>
      );
    }
    
    // If no base price set, show empty state
    if (basePrice === 0) {
      return (
        <View key={key} style={[styles.categoryCard, { opacity: 0.6 }]}>
          <Text style={styles.categoryLabel}>{label}</Text>
          <Text style={styles.categoryTime}>{timeRange}</Text>
          <View style={[styles.categoryInput, { backgroundColor: '#17364d', alignItems: 'center', justifyContent: 'center', paddingVertical: 16 }]}>
            <Text style={{ color: '#90a4ae', fontSize: 14 }}>No price set for this category</Text>
            <Text style={{ color: '#5a7a94', fontSize: 12, marginTop: 4 }}>Configure in Create Slots first</Text>
          </View>
        </View>
      );
    }
    
    const updateHours = (newHours: number) => {
      const newConfig = { ...discountConfig };
      newConfig[key] = { ...newConfig[key], selectedHours: newHours };
      
      const newDurationKey = `${newHours}.${minutes === 30 ? '5' : '0'}`;
      const newTotalHours = newHours + (minutes / 60);
      
      // Calculate auto price for new duration
      const newAutoPrice = Math.round(basePrice * newTotalHours);
      
      // If no saved price for this duration, use auto price
      if (!newConfig[key].finalPrices[newDurationKey]) {
        newConfig[key].finalPrices[newDurationKey] = newAutoPrice;
      }
      
      setDiscountConfig(newConfig);
    };
    
    const updateMinutes = (newMinutes: number) => {
      const newConfig = { ...discountConfig };
      newConfig[key] = { ...newConfig[key], selectedMinutes: newMinutes };
      
      const newDurationKey = `${hours}.${newMinutes === 30 ? '5' : '0'}`;
      const newTotalHours = hours + (newMinutes / 60);
      
      // Calculate auto price for new duration
      const newAutoPrice = Math.round(basePrice * newTotalHours);
      
      // If no saved price for this duration, use auto price
      if (!newConfig[key].finalPrices[newDurationKey]) {
        newConfig[key].finalPrices[newDurationKey] = newAutoPrice;
      }
      
      setDiscountConfig(newConfig);
    };
    
    const updateFinalPrice = (value: string) => {
      const newConfig = { ...discountConfig };
      
      // Allow empty string - parse only if there's a value
      if (value === '' || value === null || value === undefined) {
        // Store empty/0 explicitly so it doesn't fallback to autoPrice
        newConfig[key].finalPrices[durationKey] = '';
        newConfig[key].discounts[durationKey] = '0';
      } else {
        const numValue = parseInt(value) || 0;
        newConfig[key].finalPrices[durationKey] = numValue;
        
        // Calculate discount percentage
        if (autoPrice > 0 && numValue < autoPrice) {
          const discountPercent = Math.round(((autoPrice - numValue) / autoPrice) * 100);
          newConfig[key].discounts[durationKey] = String(discountPercent);
        } else {
          newConfig[key].discounts[durationKey] = '0';
        }
      }
      
      setDiscountConfig(newConfig);
    };

    // Calculate discount display - handle empty/string values
    const numericFinalPrice = typeof finalPrice === 'number' ? finalPrice : (parseInt(String(finalPrice)) || 0);
    const discountAmount = autoPrice - numericFinalPrice;
    const discountPercent = autoPrice > 0 && numericFinalPrice > 0 ? Math.round((discountAmount / autoPrice) * 100) : 0;
    
    // Display value for input - show empty if user cleared it
    const displayValue = finalPrice === '' ? '' : String(finalPrice);

    return (
      <View key={key} style={styles.categoryCard}>
        <Text style={styles.categoryLabel}>{label}</Text>
        <Text style={styles.categoryTime}>{timeRange}</Text>
        
        {/* Base Price (read-only - from CreateSlots) */}
        <View style={styles.categoryInputRow}>
          <View style={styles.categoryInputGroup}>
            <Text style={styles.inputLabel}>Base Price (1 hr)</Text>
            <View style={[styles.categoryInput, { backgroundColor: '#0d1c2b' }]}>
              <Text style={{ color: '#4caf50', fontSize: 16, fontWeight: '600', paddingVertical: 2 }}>₹{basePrice}</Text>
            </View>
          </View>
        </View>
        
        {/* Duration Selection - starts from 2 hours (1 hour = base price, no discount needed) */}
        <View style={styles.categoryInputRow}>
          <View style={styles.categoryInputGroup}>
            <Text style={styles.inputLabel}>Hours (for discount)</Text>
            <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
              {[2, 3, 4, 5, 6].map(h => (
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
        
        {/* Price Calculation for Selected Duration */}
        <View style={[styles.categoryInputRow, { backgroundColor: '#0d1c2b', padding: 12, borderRadius: 8, marginTop: 8 }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#90a4ae', fontSize: 12 }}>Auto Price ({totalHours}h)</Text>
            <Text style={{ color: '#e1f5fe', fontSize: 16 }}>₹{autoPrice}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#90a4ae', fontSize: 12 }}>Discounted Price</Text>
            <TextInput
              style={[styles.categoryInput, { marginTop: 4 }]}
              value={displayValue}
              onChangeText={updateFinalPrice}
              keyboardType="numeric"
              placeholder={String(autoPrice)}
              placeholderTextColor="#5a7a94"
            />
          </View>
          <View style={{ flex: 1, alignItems: 'flex-end' }}>
            <Text style={{ color: '#90a4ae', fontSize: 12 }}>Savings</Text>
            <Text style={{ color: discountAmount > 0 ? '#4caf50' : '#90a4ae', fontSize: 16, fontWeight: '600' }}>
              {discountAmount > 0 ? `₹${discountAmount} (${discountPercent}%)` : 'No discount'}
            </Text>
          </View>
        </View>
      </View>
    );
  }

  // Handler to save discount configuration
  async function handleSaveDiscount() {
    try {
      console.log('🔵 ========== SAVE & APPLY CLICKED ==========');
      console.log('📊 Discount Config:', JSON.stringify(discountConfig, null, 2));
      console.log('🏀 Selected Sport:', selectedSport);
      
      setSavingDiscount(true);
      
      // Build payload with sport info
      const payload = {
        sport: selectedSport,
        discounts: discountConfig
      };
      
      // Save to AsyncStorage (with sport key for multi-sport support)
      const storageKey = `categoryPricing_${selectedSport}`;
      console.log('💾 Saving to AsyncStorage with key:', storageKey);
      await AsyncStorage.setItem(storageKey, JSON.stringify(discountConfig));
      console.log('✅ Saved to AsyncStorage');
      
      // Send to backend
      console.log('🌐 Sending to backend: /owner/slots/category-discounts');
      console.log('📦 Payload:', payload);
      const response = await SlotsService.saveCategoryDiscounts(payload);
      console.log('✅ Backend response:', response);
      
      setShowDiscountModal(false);
      toast.show('✅ Multi-hour discounts saved!', { kind: 'success' });
      
      console.log('🔵 ========================================\n');
    } catch (error: any) {
      console.error('❌ Error saving discount config:', error);
      console.error('Full error:', JSON.stringify(error, null, 2));
      // Close modal first, then show toast so it's visible
      setShowDiscountModal(false);
      // Show more specific error message if available
      const errorMsg = error?.response?.data?.error || error?.message || 'Failed to save discounts';
      toast.show(`❌ ${errorMsg}`, { kind: 'error' });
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
  bookingsList: {
    marginTop: 12,
  },
  bookingItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#0a1929',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#9c27b0',
  },
  bookingTime: {
    color: '#e1f5fe',
    fontSize: 14,
    fontWeight: '600',
  },
  bookingPrice: {
    color: '#4caf50',
    fontSize: 14,
    fontWeight: '700',
  },
  bookingsMore: {
    color: '#90a4ae',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 8,
    fontStyle: 'italic',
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
