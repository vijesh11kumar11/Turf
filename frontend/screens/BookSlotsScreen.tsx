import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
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

const formatTime = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
};

const formatDateLabel = (d: Date) => {
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
};

const toLocalYMD = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const buildDateOptions = () => {
  const opts = [];
  const today = new Date();
  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    opts.push(d);
  }
  return opts;
};

const BookSlotsScreen: React.FC = () => {
  const route = useRoute<BookSlotsRoute>();
  const navigation = useNavigation<NavigationProp>();
  const { ownerId } = route.params;

  const dateOptions = buildDateOptions();
  const [selectedDate, setSelectedDate] = useState(dateOptions[0]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(false);
  const [reserving, setReserving] = useState<string | null>(null);
  const [venueName, setVenueName] = useState('');

  const fetchSlots = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/owner/slots/public', {
        params: { ownerId, date: toLocalYMD(selectedDate) },
      });
      setSlots(res.data.slots || []);
    } catch (e) {
      setSlots([]);
    } finally {
      setLoading(false);
    }
  }, [ownerId, selectedDate]);

  useEffect(() => {
    // Fetch venue name
    api.get(`/turf/${ownerId}/profile`)
      .then(r => setVenueName(r.data.turfName || r.data.username || 'Venue'))
      .catch(() => {});
  }, [ownerId]);

  useEffect(() => {
    fetchSlots();
  }, [fetchSlots]);

  const handleReserve = async (slot: Slot) => {
    Alert.alert(
      'Confirm Reservation',
      `Reserve ${formatTime(slot.startTime)} – ${formatTime(slot.endTime)} (${slot.durationMinutes} min) for ₹${slot.price}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reserve',
          onPress: async () => {
            setReserving(slot._id);
            try {
              await api.post(`/owner/slots/${slot._id}/reserve`);
              Alert.alert('Reserved!', 'Your slot has been reserved. Complete payment to confirm booking.');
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

  const availableSlots = slots.filter(s => s.status === 'available');
  const otherSlots = slots.filter(s => s.status !== 'available');

  const renderSlot = ({ item }: { item: Slot }) => {
    const isAvailable = item.status === 'available';
    const discountedPrice = item.discountPercent
      ? Math.round(item.price * (1 - item.discountPercent / 100))
      : null;

    return (
      <View style={[styles.slotCard, !isAvailable && styles.slotCardUnavailable]}>
        <View style={styles.slotInfo}>
          <Text style={styles.slotTime}>
            {formatTime(item.startTime)} – {formatTime(item.endTime)}
          </Text>
          <Text style={styles.slotDuration}>{item.durationMinutes} min</Text>
          {item.status !== 'available' && (
            <View style={[styles.statusBadge, { backgroundColor: item.status === 'reserved' ? '#f9a825' : '#c62828' }]}>
              <Text style={styles.statusBadgeText}>{item.status.toUpperCase()}</Text>
            </View>
          )}
        </View>
        <View style={styles.slotPriceCol}>
          {discountedPrice ? (
            <>
              <Text style={styles.slotPriceStrike}>₹{item.price}</Text>
              <Text style={styles.slotPrice}>₹{discountedPrice}</Text>
              <Text style={styles.discountBadge}>{item.discountPercent}% OFF</Text>
            </>
          ) : (
            <Text style={styles.slotPrice}>₹{item.price}</Text>
          )}
          {isAvailable && (
            <TouchableOpacity
              style={[styles.reserveBtn, reserving === item._id && styles.reserveBtnDisabled]}
              onPress={() => handleReserve(item)}
              disabled={!!reserving}
            >
              {reserving === item._id ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.reserveBtnText}>Reserve</Text>
              )}
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Book a Slot</Text>
          {venueName ? <Text style={styles.headerSub}>{venueName}</Text> : null}
        </View>
        <View style={{ width: 60 }} />
      </View>

      {/* Date Picker Strip */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.dateStrip}
        contentContainerStyle={styles.dateStripContent}
      >
        {dateOptions.map((d, i) => {
          const isSelected = toLocalYMD(d) === toLocalYMD(selectedDate);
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

      {/* Slots List */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#e65100" />
          <Text style={styles.loadingText}>Loading slots...</Text>
        </View>
      ) : slots.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.emptyIcon}>🏟️</Text>
          <Text style={styles.emptyTitle}>No slots available</Text>
          <Text style={styles.emptyDesc}>Try a different date</Text>
        </View>
      ) : (
        <FlatList
          data={[...availableSlots, ...otherSlots]}
          keyExtractor={item => item._id}
          renderItem={renderSlot}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            availableSlots.length > 0 ? (
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionHeaderText}>✅ Available ({availableSlots.length})</Text>
              </View>
            ) : (
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionHeaderText}>No open slots for this date</Text>
              </View>
            )
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e65100',
    paddingTop: Platform.OS === 'ios' ? 50 : 16,
    paddingBottom: 16,
    paddingHorizontal: 16,
  },
  backBtn: { width: 60 },
  backBtnText: { color: '#fff', fontSize: 15, fontWeight: '500' },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },
  headerSub: { color: '#ffe0cc', fontSize: 13, marginTop: 2 },

  dateStrip: { backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#eee' },
  dateStripContent: { paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  datePill: {
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#f0f0f0',
    minWidth: 56,
    marginRight: 8,
  },
  datePillSelected: { backgroundColor: '#e65100' },
  datePillDay: { fontSize: 11, color: '#666', fontWeight: '500' },
  datePillNum: { fontSize: 16, color: '#333', fontWeight: '700', marginTop: 2 },
  datePillTextSelected: { color: '#fff' },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 60 },
  loadingText: { color: '#888', marginTop: 12 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#333' },
  emptyDesc: { fontSize: 14, color: '#888', marginTop: 4 },

  listContent: { padding: 12 },
  sectionHeader: {
    paddingVertical: 8,
    paddingHorizontal: 4,
    marginBottom: 4,
  },
  sectionHeaderText: { fontSize: 13, fontWeight: '700', color: '#555', textTransform: 'uppercase' },

  slotCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
    borderLeftWidth: 4,
    borderLeftColor: '#e65100',
  },
  slotCardUnavailable: {
    opacity: 0.6,
    borderLeftColor: '#ccc',
  },
  slotInfo: { flex: 1 },
  slotTime: { fontSize: 16, fontWeight: '700', color: '#222' },
  slotDuration: { fontSize: 13, color: '#666', marginTop: 3 },
  statusBadge: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  statusBadgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },

  slotPriceCol: { alignItems: 'flex-end' },
  slotPrice: { fontSize: 18, fontWeight: '800', color: '#e65100' },
  slotPriceStrike: { fontSize: 13, color: '#aaa', textDecorationLine: 'line-through' },
  discountBadge: { fontSize: 11, color: '#2e7d32', fontWeight: '700', marginBottom: 4 },

  reserveBtn: {
    marginTop: 8,
    backgroundColor: '#e65100',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 20,
  },
  reserveBtnDisabled: { opacity: 0.6 },
  reserveBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
});

export default BookSlotsScreen;
