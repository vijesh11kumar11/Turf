import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ScrollView,
  Platform,
} from 'react-native';
import { useRoute, RouteProp, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';
import api from '../services/api';

type BookSlotsRoute = RouteProp<RootStackParamList, 'BookSlots'>;
type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

interface Slot {
  _id: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  price: number;
  discountPercent?: number | null;
  status: 'available' | 'reserved' | 'booked' | 'closed';
}

// Sport icon map — emoji-free fallback text for cross-platform safety
const SPORT_ICONS: Record<string, string> = {
  football: '⚽',
  basketball: '🏀',
  badminton: '🏸',
  cricket: '🏏',
  tennis: '🎾',
  volleyball: '🏐',
  golf: '⛳',
  swimming: '🏊',
  kabaddi: '🤼',
  hockey: '🏑',
};

const getSportIcon = (sport: string) => SPORT_ICONS[sport.toLowerCase()] ?? '🏟';
const getSportLabel = (sport: string) =>
  sport.charAt(0).toUpperCase() + sport.slice(1);

const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });

// Use UTC date string — matches how slots are keyed in the DB (IST day = UTC midnight bucket)
const toApiDate = (d: Date) => d.toISOString().slice(0, 10);

const buildDateOptions = () => {
  const today = new Date();
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    return d;
  });
};

const ACCENT = '#e65100';

const BookSlotsScreen: React.FC = () => {
  const route = useRoute<BookSlotsRoute>();
  const navigation = useNavigation<NavigationProp>();
  const { ownerId } = route.params;

  const dateOptions = buildDateOptions();

  // Step 1 — sport selection
  const [sports, setSports] = useState<string[]>([]);
  const [sportsLoading, setSportsLoading] = useState(true);
  const [selectedSport, setSelectedSport] = useState<string | null>(null);

  // Step 2 — date + slots
  const [selectedDate, setSelectedDate] = useState(dateOptions[0]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [reserving, setReserving] = useState<string | null>(null);
  const [venueName, setVenueName] = useState('');

  useEffect(() => {
    Promise.all([
      api.get(`/turf/${ownerId}/profile`)
        .then(r => setVenueName(r.data.turfName || r.data.username || 'Venue'))
        .catch(() => {}),
      api.get('/owner/slots/public-sports', { params: { ownerId } })
        .then(r => setSports(r.data.sports || []))
        .catch(() => setSports([]))
        .finally(() => setSportsLoading(false)),
    ]);
  }, [ownerId]);

  const fetchSlots = useCallback(async () => {
    if (!selectedSport) return;
    setSlotsLoading(true);
    try {
      const res = await api.get('/owner/slots/public', {
        // Send UTC-based date string so it matches how slots are stored in DB
        params: { ownerId, date: toApiDate(selectedDate), sportType: selectedSport },
      });
      setSlots(res.data.slots || []);
    } catch {
      setSlots([]);
    } finally {
      setSlotsLoading(false);
    }
  }, [ownerId, selectedDate, selectedSport]);

  useEffect(() => {
    if (selectedSport) fetchSlots();
  }, [fetchSlots]);

  const handleReserve = (slot: Slot) => {
    Alert.alert(
      'Confirm Reservation',
      `Reserve ${formatTime(slot.startTime)} – ${formatTime(slot.endTime)} (${slot.durationMinutes} min) for Rs.${slot.price}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reserve',
          onPress: async () => {
            setReserving(slot._id);
            try {
              await api.post(`/owner/slots/${slot._id}/reserve`);
              Alert.alert('Reserved!', 'Your slot is reserved. Complete payment to confirm booking.');
              fetchSlots();
            } catch (e: any) {
              Alert.alert('Failed', e?.response?.data?.error || 'Could not reserve this slot.');
            } finally {
              setReserving(null);
            }
          },
        },
      ]
    );
  };

  const renderSportCard = (sport: string) => {
    const selected = selectedSport === sport;
    return (
      <TouchableOpacity
        key={sport}
        style={[styles.sportCard, selected && styles.sportCardSelected]}
        onPress={() => { setSelectedSport(sport); setSlots([]); }}
        activeOpacity={0.8}
      >
        <Text style={styles.sportIcon}>{getSportIcon(sport)}</Text>
        <Text style={[styles.sportLabel, selected && styles.sportLabelSelected]}>{getSportLabel(sport)}</Text>
        {selected && (
          <View style={styles.sportCheckBadge}>
            <Text style={styles.sportCheckText}>✓</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const renderSlot = (slot: Slot) => {
    const isAvailable = slot.status === 'available';
    const discountedPrice = slot.discountPercent
      ? Math.round(slot.price * (1 - slot.discountPercent / 100))
      : null;
    return (
      <View key={slot._id} style={[styles.slotCard, !isAvailable && styles.slotCardUnavailable]}>
        <View style={styles.slotInfo}>
          <Text style={styles.slotTime}>{formatTime(slot.startTime)} – {formatTime(slot.endTime)}</Text>
          <Text style={styles.slotDuration}>{slot.durationMinutes} min</Text>
          {!isAvailable && (
            <View style={[styles.statusBadge, { backgroundColor: slot.status === 'reserved' ? '#f9a825' : '#c62828' }]}>
              <Text style={styles.statusBadgeText}>{slot.status.toUpperCase()}</Text>
            </View>
          )}
        </View>
        <View style={styles.slotPriceCol}>
          {discountedPrice ? (
            <>
              <Text style={styles.slotPriceStrike}>Rs.{slot.price}</Text>
              <Text style={styles.slotPrice}>Rs.{discountedPrice}</Text>
              <Text style={styles.discountBadge}>{slot.discountPercent}% OFF</Text>
            </>
          ) : (
            <Text style={styles.slotPrice}>Rs.{slot.price}</Text>
          )}
          {isAvailable && (
            <TouchableOpacity
              style={[styles.reserveBtn, reserving === slot._id && styles.reserveBtnDisabled]}
              onPress={() => handleReserve(slot)}
              disabled={!!reserving}
            >
              {reserving === slot._id
                ? <ActivityIndicator size="small" color="#fff" />
                : <Text style={styles.reserveBtnText}>Reserve</Text>
              }
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  const availableSlots = slots.filter(s => s.status === 'available');
  const otherSlots = slots.filter(s => s.status !== 'available');

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backBtnText}>Back</Text>
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Book a Slot</Text>
          {venueName ? <Text style={styles.headerSub}>{venueName}</Text> : null}
        </View>
        <View style={{ width: 60 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

        {/* Step 1 — Sport Selection */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>1. Select Sport</Text>
          {sportsLoading ? (
            <ActivityIndicator color={ACCENT} style={{ marginTop: 16 }} />
          ) : sports.length === 0 ? (
            <Text style={styles.emptyDesc}>No sports available for this venue yet.</Text>
          ) : (
            <View style={styles.sportsGrid}>
              {sports.map(renderSportCard)}
            </View>
          )}
        </View>

        {/* Step 2 — Date Selection */}
        {selectedSport && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>2. Select Date</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dateStripContent}>
              {dateOptions.map((d, i) => {
                const isSelected = toApiDate(d) === toApiDate(selectedDate);
                return (
                  <TouchableOpacity
                    key={i}
                    style={[styles.datePill, isSelected && styles.datePillSelected]}
                    onPress={() => setSelectedDate(d)}
                  >
                    <Text style={[styles.datePillDay, isSelected && styles.datePillTextSelected]}>
                      {i === 0 ? 'Today' : d.toLocaleDateString('en-IN', { weekday: 'short' })}
                    </Text>
                    <Text style={[styles.datePillNum, isSelected && styles.datePillTextSelected]}>
                      {d.getDate()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Step 3 — Slot List */}
        {selectedSport && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              3. Slots — {getSportIcon(selectedSport)} {getSportLabel(selectedSport)}
            </Text>
            {slotsLoading ? (
              <View style={styles.center}>
                <ActivityIndicator size="large" color={ACCENT} />
              </View>
            ) : slots.length === 0 ? (
              <View style={styles.center}>
                <Text style={styles.emptyTitle}>No slots available</Text>
                <Text style={styles.emptyDesc}>Try a different date</Text>
              </View>
            ) : (
              <>
                {availableSlots.length > 0 && (
                  <Text style={styles.slotGroupLabel}>Available ({availableSlots.length})</Text>
                )}
                {[...availableSlots, ...otherSlots].map(renderSlot)}
              </>
            )}
          </View>
        )}

      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ACCENT,
    paddingTop: Platform.OS === 'ios' ? 50 : 16,
    paddingBottom: 16,
    paddingHorizontal: 16,
  },
  backBtn: { width: 60 },
  backBtnText: { color: '#fff', fontSize: 15, fontWeight: '500' },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },
  headerSub: { color: '#ffe0cc', fontSize: 13, marginTop: 2 },
  scrollContent: { padding: 16, paddingBottom: 40 },

  section: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.07,
    shadowRadius: 4,
    elevation: 2,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#333', marginBottom: 14 },

  sportsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  sportCard: {
    width: '30%',
    aspectRatio: 1,
    borderRadius: 12,
    backgroundColor: '#f0f0f0',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
    position: 'relative',
  },
  sportCardSelected: { backgroundColor: '#fff3e0', borderColor: ACCENT },
  sportIcon: { fontSize: 30, marginBottom: 6 },
  sportLabel: { fontSize: 12, fontWeight: '600', color: '#555', textAlign: 'center' },
  sportLabelSelected: { color: ACCENT },
  sportCheckBadge: {
    position: 'absolute', top: 4, right: 4,
    backgroundColor: ACCENT, width: 18, height: 18, borderRadius: 9,
    alignItems: 'center', justifyContent: 'center',
  },
  sportCheckText: { color: '#fff', fontSize: 10, fontWeight: '800' },

  dateStripContent: { paddingVertical: 4 },
  datePill: {
    alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 20, backgroundColor: '#f0f0f0', minWidth: 56, marginRight: 8,
  },
  datePillSelected: { backgroundColor: ACCENT },
  datePillDay: { fontSize: 11, color: '#666', fontWeight: '500' },
  datePillNum: { fontSize: 16, color: '#333', fontWeight: '700', marginTop: 2 },
  datePillTextSelected: { color: '#fff' },

  slotGroupLabel: { fontSize: 12, fontWeight: '700', color: '#555', textTransform: 'uppercase', marginBottom: 8 },
  slotCard: {
    backgroundColor: '#fafafa', borderRadius: 10, padding: 14, marginBottom: 10,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    borderLeftWidth: 4, borderLeftColor: ACCENT, borderWidth: 1, borderColor: '#eee',
  },
  slotCardUnavailable: { opacity: 0.55, borderLeftColor: '#ccc' },
  slotInfo: { flex: 1 },
  slotTime: { fontSize: 15, fontWeight: '700', color: '#222' },
  slotDuration: { fontSize: 12, color: '#777', marginTop: 3 },
  statusBadge: {
    alignSelf: 'flex-start', marginTop: 6, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10,
  },
  statusBadgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  slotPriceCol: { alignItems: 'flex-end' },
  slotPrice: { fontSize: 18, fontWeight: '800', color: ACCENT },
  slotPriceStrike: { fontSize: 12, color: '#aaa', textDecorationLine: 'line-through' },
  discountBadge: { fontSize: 11, color: '#2e7d32', fontWeight: '700', marginBottom: 4 },
  reserveBtn: { marginTop: 8, backgroundColor: ACCENT, paddingHorizontal: 16, paddingVertical: 7, borderRadius: 20 },
  reserveBtnDisabled: { opacity: 0.6 },
  reserveBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },

  center: { alignItems: 'center', paddingVertical: 24 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#333' },
  emptyDesc: { fontSize: 13, color: '#888', marginTop: 4 },
});

export default BookSlotsScreen;
