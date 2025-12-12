import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  Switch,
  ActivityIndicator,
  StyleSheet
} from 'react-native';
import { BookingPolicyService } from '../services/BookingPolicyService';

export default function BookingPolicyScreen() {
  const [loading, setLoading] = useState(false);
  const [policies, setPolicies] = useState<any[]>([]);
  
  // Form state
  const [minDuration, setMinDuration] = useState('30');
  const [maxDuration, setMaxDuration] = useState('120');
  const [minLeadTime, setMinLeadTime] = useState('0');
  const [maxAdvance, setMaxAdvance] = useState('30');
  const [cancelWindow, setCancelWindow] = useState('60');
  const [cancelFee, setCancelFee] = useState('0');
  
  // Recurring blackout form
  const [showBlackoutForm, setShowBlackoutForm] = useState(false);
  const [blackoutName, setBlackoutName] = useState('');
  const [blackoutRecurrence, setBlackoutRecurrence] = useState<'DAILY' | 'WEEKLY' | 'MONTHLY'>('WEEKLY');
  const [blackoutDays, setBlackoutDays] = useState<number>(0); // bitmask
  const [blackoutDayOfMonth, setBlackoutDayOfMonth] = useState('1');
  const [blackoutStartTime, setBlackoutStartTime] = useState('09:00');
  const [blackoutEndTime, setBlackoutEndTime] = useState('10:00');
  const [blackoutFrom, setBlackoutFrom] = useState(new Date().toISOString().slice(0, 10));
  const [blackoutUntil, setBlackoutUntil] = useState('');
  const [recurringBlackouts, setRecurringBlackouts] = useState<any[]>([]);
  
  // Maintenance window form
  const [showMaintenanceForm, setShowMaintenanceForm] = useState(false);
  const [maintenanceName, setMaintenanceName] = useState('');
  const [maintenanceStart, setMaintenanceStart] = useState('');
  const [maintenanceEnd, setMaintenanceEnd] = useState('');
  const [maintenanceReason, setMaintenanceReason] = useState('');
  const [maintenanceWindows, setMaintenanceWindows] = useState<any[]>([]);

  useEffect(() => {
    loadPolicies();
  }, []);

  const loadPolicies = async () => {
    try {
      setLoading(true);
      const response = await BookingPolicyService.listPolicies();
      setPolicies(response.data.policies || []);
      
      // Load first policy into form if exists
      if (response.data.policies && response.data.policies.length > 0) {
        const policy = response.data.policies[0];
        setMinDuration(String(policy.min_booking_duration || 30));
        setMaxDuration(String(policy.max_booking_duration || 120));
        setMinLeadTime(String(policy.min_lead_time || 0));
        setMaxAdvance(String(policy.max_advance_booking || 30));
        setCancelWindow(String(policy.cancellation_window || 60));
        setCancelFee(String(policy.cancellation_fee_percent || 0));
        setRecurringBlackouts(policy.recurring_blackouts || []);
        setMaintenanceWindows(policy.maintenance_windows || []);
      }
    } catch (error) {
      console.error('Load policies error:', error);
      Alert.alert('Error', 'Failed to load policies');
    } finally {
      setLoading(false);
    }
  };

  const savePolicy = async () => {
    try {
      setLoading(true);
      await BookingPolicyService.upsertPolicy({
        min_booking_duration: parseInt(minDuration),
        max_booking_duration: parseInt(maxDuration),
        min_lead_time: parseInt(minLeadTime),
        max_advance_booking: parseInt(maxAdvance),
        cancellation_window: parseInt(cancelWindow),
        cancellation_fee_percent: parseInt(cancelFee),
        recurring_blackouts: recurringBlackouts,
        maintenance_windows: maintenanceWindows,
        status: 'ACTIVE'
      });
      Alert.alert('Success', 'Booking policy saved');
      loadPolicies();
    } catch (error) {
      console.error('Save policy error:', error);
      Alert.alert('Error', 'Failed to save policy');
    } finally {
      setLoading(false);
    }
  };

  const addBlackout = () => {
    if (!blackoutName.trim()) {
      Alert.alert('Error', 'Enter blackout name');
      return;
    }
    
    const blackout: any = {
      name: blackoutName,
      recurrence: blackoutRecurrence,
      time_start: blackoutStartTime,
      time_end: blackoutEndTime,
      effective_from: new Date(blackoutFrom),
      effective_until: blackoutUntil ? new Date(blackoutUntil) : null,
      status: 'ACTIVE'
    };
    
    if (blackoutRecurrence === 'WEEKLY') {
      blackout.days_of_week = blackoutDays;
    }
    if (blackoutRecurrence === 'MONTHLY') {
      blackout.day_of_month = parseInt(blackoutDayOfMonth);
    }
    
    setRecurringBlackouts([...recurringBlackouts, blackout]);
    setShowBlackoutForm(false);
    setBlackoutName('');
    setBlackoutDays(0);
  };

  const removeBlackout = (index: number) => {
    setRecurringBlackouts(recurringBlackouts.filter((_, i) => i !== index));
  };

  const addMaintenance = () => {
    if (!maintenanceName.trim() || !maintenanceStart || !maintenanceEnd) {
      Alert.alert('Error', 'Fill all maintenance fields');
      return;
    }
    
    setMaintenanceWindows([...maintenanceWindows, {
      name: maintenanceName,
      start_time: new Date(maintenanceStart),
      end_time: new Date(maintenanceEnd),
      reason: maintenanceReason
    }]);
    
    setShowMaintenanceForm(false);
    setMaintenanceName('');
    setMaintenanceStart('');
    setMaintenanceEnd('');
    setMaintenanceReason('');
  };

  const removeMaintenance = (index: number) => {
    setMaintenanceWindows(maintenanceWindows.filter((_, i) => i !== index));
  };

  const toggleBlackoutDay = (dayIndex: number) => {
    const mask = 1 << dayIndex;
    setBlackoutDays(blackoutDays ^ mask);
  };

  if (loading && policies.length === 0) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#1976d2" />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Booking Rules & Policies</Text>
        <Text style={styles.subtitle}>Configure constraints for slot bookings</Text>
      </View>

      {/* Duration Constraints */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Booking Duration</Text>
        <View style={styles.row}>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Min Duration (min)</Text>
            <TextInput
              style={styles.input}
              value={minDuration}
              onChangeText={setMinDuration}
              keyboardType="numeric"
              placeholder="30"
            />
          </View>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Max Duration (min)</Text>
            <TextInput
              style={styles.input}
              value={maxDuration}
              onChangeText={setMaxDuration}
              keyboardType="numeric"
              placeholder="120"
            />
          </View>
        </View>
      </View>

      {/* Advance Booking */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Advance Booking</Text>
        <View style={styles.row}>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Min Lead Time (min)</Text>
            <TextInput
              style={styles.input}
              value={minLeadTime}
              onChangeText={setMinLeadTime}
              keyboardType="numeric"
              placeholder="0"
            />
          </View>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Max Advance (days)</Text>
            <TextInput
              style={styles.input}
              value={maxAdvance}
              onChangeText={setMaxAdvance}
              keyboardType="numeric"
              placeholder="30"
            />
          </View>
        </View>
      </View>

      {/* Cancellation Policy */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Cancellation Policy</Text>
        <View style={styles.row}>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Free Cancel Window (min)</Text>
            <TextInput
              style={styles.input}
              value={cancelWindow}
              onChangeText={setCancelWindow}
              keyboardType="numeric"
              placeholder="60"
            />
          </View>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Fee After Window (%)</Text>
            <TextInput
              style={styles.input}
              value={cancelFee}
              onChangeText={setCancelFee}
              keyboardType="numeric"
              placeholder="0"
            />
          </View>
        </View>
      </View>

      {/* Recurring Blackouts */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recurring Blackouts</Text>
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => setShowBlackoutForm(!showBlackoutForm)}
          >
            <Text style={styles.addButtonText}>{showBlackoutForm ? '−' : '+'}</Text>
          </TouchableOpacity>
        </View>

        {showBlackoutForm && (
          <View style={styles.form}>
            <TextInput
              style={styles.input}
              placeholder="Blackout name (e.g., Weekly Maintenance)"
              value={blackoutName}
              onChangeText={setBlackoutName}
            />
            
            <View style={styles.radioGroup}>
              {(['DAILY', 'WEEKLY', 'MONTHLY'] as const).map((type) => (
                <TouchableOpacity
                  key={type}
                  style={[styles.radio, blackoutRecurrence === type && styles.radioSelected]}
                  onPress={() => setBlackoutRecurrence(type)}
                >
                  <Text style={styles.radioText}>{type}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {blackoutRecurrence === 'WEEKLY' && (
              <View style={styles.daysRow}>
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, idx) => (
                  <TouchableOpacity
                    key={day}
                    style={[styles.dayButton, (blackoutDays & (1 << idx)) && styles.dayButtonSelected]}
                    onPress={() => toggleBlackoutDay(idx)}
                  >
                    <Text style={styles.dayButtonText}>{day}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {blackoutRecurrence === 'MONTHLY' && (
              <TextInput
                style={styles.input}
                placeholder="Day of month (1-31)"
                value={blackoutDayOfMonth}
                onChangeText={setBlackoutDayOfMonth}
                keyboardType="numeric"
              />
            )}

            <View style={styles.row}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Start time (HH:MM)"
                value={blackoutStartTime}
                onChangeText={setBlackoutStartTime}
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="End time (HH:MM)"
                value={blackoutEndTime}
                onChangeText={setBlackoutEndTime}
              />
            </View>

            <View style={styles.row}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Effective from (YYYY-MM-DD)"
                value={blackoutFrom}
                onChangeText={setBlackoutFrom}
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Until (optional)"
                value={blackoutUntil}
                onChangeText={setBlackoutUntil}
              />
            </View>

            <TouchableOpacity style={styles.saveButton} onPress={addBlackout}>
              <Text style={styles.saveButtonText}>Add Blackout</Text>
            </TouchableOpacity>
          </View>
        )}

        {recurringBlackouts.map((blackout, idx) => (
          <View key={idx} style={styles.listItem}>
            <View style={{ flex: 1 }}>
              <Text style={styles.listItemTitle}>{blackout.name}</Text>
              <Text style={styles.listItemSubtitle}>
                {blackout.recurrence} • {blackout.time_start}-{blackout.time_end}
              </Text>
            </View>
            <TouchableOpacity onPress={() => removeBlackout(idx)}>
              <Text style={styles.deleteText}>Delete</Text>
            </TouchableOpacity>
          </View>
        ))}
      </View>
      
      {/* Maintenance Windows */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Maintenance Windows</Text>
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => setShowMaintenanceForm(!showMaintenanceForm)}
          >
            <Text style={styles.addButtonText}>{showMaintenanceForm ? '−' : '+'}</Text>
          </TouchableOpacity>
        </View>

        {showMaintenanceForm && (
          <View style={styles.form}>
            <TextInput
              style={styles.input}
              placeholder="Maintenance name"
              value={maintenanceName}
              onChangeText={setMaintenanceName}
            />
            <TextInput
              style={styles.input}
              placeholder="Start (YYYY-MM-DD HH:MM)"
              value={maintenanceStart}
              onChangeText={setMaintenanceStart}
            />
            <TextInput
              style={styles.input}
              placeholder="End (YYYY-MM-DD HH:MM)"
              value={maintenanceEnd}
              onChangeText={setMaintenanceEnd}
            />
            <TextInput
              style={styles.input}
              placeholder="Reason (optional)"
              value={maintenanceReason}
              onChangeText={setMaintenanceReason}
            />
            <TouchableOpacity style={styles.saveButton} onPress={addMaintenance}>
              <Text style={styles.saveButtonText}>Add Maintenance</Text>
            </TouchableOpacity>
          </View>
        )}

        {maintenanceWindows.map((window, idx) => (
          <View key={idx} style={styles.listItem}>
            <View style={{ flex: 1 }}>
              <Text style={styles.listItemTitle}>{window.name}</Text>
              <Text style={styles.listItemSubtitle}>
                {new Date(window.start_time).toLocaleString()} - {new Date(window.end_time).toLocaleString()}
              </Text>
              {window.reason && <Text style={styles.listItemSubtitle}>{window.reason}</Text>}
            </View>
            <TouchableOpacity onPress={() => removeMaintenance(idx)}>
              <Text style={styles.deleteText}>Delete</Text>
            </TouchableOpacity>
          </View>
        ))}
      </View>

      {/* Save Button */}
      <TouchableOpacity 
        style={[styles.mainSaveButton, loading && styles.mainSaveButtonDisabled]} 
        onPress={savePolicy}
        disabled={loading}
      >
        <Text style={styles.mainSaveButtonText}>
          {loading ? 'Saving...' : 'Save Policy'}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a1929',
  },
  header: {
    padding: 20,
    backgroundColor: '#10293d',
    borderBottomWidth: 1,
    borderBottomColor: '#1e3a52',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#e1f5fe',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#90a4ae',
  },
  section: {
    padding: 16,
    marginTop: 16,
    backgroundColor: '#10293d',
    borderRadius: 8,
    marginHorizontal: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#e1f5fe',
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  inputGroup: {
    flex: 1,
  },
  label: {
    fontSize: 12,
    color: '#90a4ae',
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#17364d',
    color: '#e1f5fe',
    borderWidth: 1,
    borderColor: '#275372',
    borderRadius: 6,
    padding: 10,
    fontSize: 14,
  },
  addButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#1976d2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '700',
  },
  form: {
    gap: 12,
    marginTop: 12,
  },
  radioGroup: {
    flexDirection: 'row',
    gap: 8,
  },
  radio: {
    flex: 1,
    padding: 10,
    borderWidth: 1,
    borderColor: '#275372',
    borderRadius: 6,
    alignItems: 'center',
  },
  radioSelected: {
    backgroundColor: '#1976d2',
    borderColor: '#1976d2',
  },
  radioText: {
    color: '#e1f5fe',
    fontSize: 12,
    fontWeight: '600',
  },
  daysRow: {
    flexDirection: 'row',
    gap: 4,
  },
  dayButton: {
    flex: 1,
    padding: 8,
    borderWidth: 1,
    borderColor: '#275372',
    borderRadius: 4,
    alignItems: 'center',
  },
  dayButtonSelected: {
    backgroundColor: '#1976d2',
    borderColor: '#1976d2',
  },
  dayButtonText: {
    color: '#e1f5fe',
    fontSize: 10,
    fontWeight: '600',
  },
  saveButton: {
    backgroundColor: '#1976d2',
    padding: 12,
    borderRadius: 6,
    alignItems: 'center',
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  listItem: {
    flexDirection: 'row',
    padding: 12,
    backgroundColor: '#17364d',
    borderRadius: 6,
    marginTop: 8,
    alignItems: 'center',
  },
  listItemTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#e1f5fe',
    marginBottom: 2,
  },
  listItemSubtitle: {
    fontSize: 12,
    color: '#90a4ae',
  },
  deleteText: {
    color: '#ef5350',
    fontSize: 12,
    fontWeight: '600',
  },
  mainSaveButton: {
    backgroundColor: '#1976d2',
    padding: 16,
    margin: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  mainSaveButtonDisabled: {
    opacity: 0.5,
  },
  mainSaveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
});
