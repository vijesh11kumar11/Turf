import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Switch,
  ActivityIndicator,
  StyleSheet,
  Image
} from 'react-native';
import { api } from '../services/api';

interface Sport {
  _id: string;
  name: string;
  icon?: string;
  active: boolean;
  teamSize?: {
    min: number;
    max: number;
  };
  defaultDuration: number; // minutes
  minBookingDuration: number;
  maxBookingDuration: number;
  splitPricingEnabled: boolean;
  defaultPrice?: number;
  defaultPriceHalf?: number;
  defaultPriceFull?: number;
  description?: string;
  rules?: string[];
  equipment?: string[];
  created_at?: string;
}

export default function ManageSportsScreen() {
  const [loading, setLoading] = useState(false);
  const [sports, setSports] = useState<Sport[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('⚽');
  const [active, setActive] = useState(true);
  const [teamSizeMin, setTeamSizeMin] = useState('5');
  const [teamSizeMax, setTeamSizeMax] = useState('11');
  const [defaultDuration, setDefaultDuration] = useState('60');
  const [minDuration, setMinDuration] = useState('30');
  const [maxDuration, setMaxDuration] = useState('120');
  const [splitPricing, setSplitPricing] = useState(false);
  const [defaultPrice, setDefaultPrice] = useState('');
  const [defaultPriceHalf, setDefaultPriceHalf] = useState('');
  const [defaultPriceFull, setDefaultPriceFull] = useState('');
  const [description, setDescription] = useState('');
  const [rules, setRules] = useState('');
  const [equipment, setEquipment] = useState('');

  const sportIcons = ['⚽', '🏏', '🏀', '🏐', '🎾', '🏸', '🏑', '⛳'];
  const commonSports = [
    { name: 'Football', icon: '⚽', team: [5, 11], duration: 60 },
    { name: 'Cricket', icon: '🏏', team: [2, 11], duration: 90 },
    { name: 'Basketball', icon: '🏀', team: [5, 10], duration: 60 },
    { name: 'Volleyball', icon: '🏐', team: [6, 12], duration: 60 },
    { name: 'Tennis', icon: '🎾', team: [2, 4], duration: 60 },
    { name: 'Badminton', icon: '🏸', team: [2, 4], duration: 45 },
    { name: 'Hockey', icon: '🏑', team: [6, 11], duration: 60 },
    { name: 'Golf', icon: '⛳', team: [1, 4], duration: 120 }
  ];

  useEffect(() => {
    loadSports();
  }, []);

  const loadSports = async () => {
    try {
      setLoading(true);
      const response = await api.get('/owner/sports');
      setSports(response.data.sports || []);
    } catch (error) {
      console.error('Load sports error:', error);
      alert('Failed to load sports');
    } finally {
      setLoading(false);
    }
  };

  const saveSport = async () => {
    if (!name.trim()) {
      alert('Enter sport name');
      return;
    }

    try {
      setLoading(true);
      const sportData: any = {
        name: name.trim(),
        icon,
        active,
        teamSize: {
          min: parseInt(teamSizeMin),
          max: parseInt(teamSizeMax)
        },
        defaultDuration: parseInt(defaultDuration),
        minBookingDuration: parseInt(minDuration),
        maxBookingDuration: parseInt(maxDuration),
        splitPricingEnabled: splitPricing,
        description: description.trim(),
        rules: rules.split('\n').filter(r => r.trim()),
        equipment: equipment.split('\n').filter(e => e.trim())
      };

      if (splitPricing) {
        if (defaultPriceHalf) sportData.defaultPriceHalf = parseFloat(defaultPriceHalf);
        if (defaultPriceFull) sportData.defaultPriceFull = parseFloat(defaultPriceFull);
      } else {
        if (defaultPrice) sportData.defaultPrice = parseFloat(defaultPrice);
      }

      if (editingId) {
        await api.put(`/owner/sports/${editingId}`, sportData);
        alert('Sport updated successfully');
      } else {
        await api.post('/owner/sports', sportData);
        alert('Sport added successfully');
      }

      resetForm();
      loadSports();
    } catch (error: any) {
      console.error('Save sport error:', error);
      alert(error.response?.data?.error || 'Failed to save sport');
    } finally {
      setLoading(false);
    }
  };

  const editSport = (sport: Sport) => {
    setEditingId(sport._id);
    setName(sport.name);
    setIcon(sport.icon || '⚽');
    setActive(sport.active);
    setTeamSizeMin(String(sport.teamSize?.min || 5));
    setTeamSizeMax(String(sport.teamSize?.max || 11));
    setDefaultDuration(String(sport.defaultDuration || 60));
    setMinDuration(String(sport.minBookingDuration || 30));
    setMaxDuration(String(sport.maxBookingDuration || 120));
    setSplitPricing(sport.splitPricingEnabled || false);
    setDefaultPrice(sport.defaultPrice ? String(sport.defaultPrice) : '');
    setDefaultPriceHalf(sport.defaultPriceHalf ? String(sport.defaultPriceHalf) : '');
    setDefaultPriceFull(sport.defaultPriceFull ? String(sport.defaultPriceFull) : '');
    setDescription(sport.description || '');
    setRules((sport.rules || []).join('\n'));
    setEquipment((sport.equipment || []).join('\n'));
    setShowForm(true);
  };

  const deleteSport = async (id: string) => {
    // Use browser confirm for web compatibility
    const confirmed = window.confirm('Are you sure you want to delete this sport? This will affect all related slots.');
    
    if (confirmed) {
      try {
        setLoading(true);
        await api.delete(`/owner/sports/${id}`);
        alert('Sport deleted successfully');
        loadSports();
      } catch (error) {
        console.error('Delete error:', error);
        alert('Failed to delete sport');
      } finally {
        setLoading(false);
      }
    }
  };

  const toggleSportStatus = async (sport: Sport) => {
    try {
      await api.put(`/owner/sports/${sport._id}`, { active: !sport.active });
      loadSports();
    } catch (error) {
      alert('Failed to update status');
    }
  };

  const quickAddSport = (sport: typeof commonSports[0]) => {
    setName(sport.name);
    setIcon(sport.icon);
    setTeamSizeMin(String(sport.team[0]));
    setTeamSizeMax(String(sport.team[1]));
    setDefaultDuration(String(sport.duration));
    setShowForm(true);
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setIcon('⚽');
    setActive(true);
    setTeamSizeMin('5');
    setTeamSizeMax('11');
    setDefaultDuration('60');
    setMinDuration('30');
    setMaxDuration('120');
    setSplitPricing(false);
    setDefaultPrice('');
    setDefaultPriceHalf('');
    setDefaultPriceFull('');
    setDescription('');
    setRules('');
    setEquipment('');
    setShowForm(false);
  };

  return (
    <ScrollView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Manage Sports</Text>
        <Text style={styles.subtitle}>Configure sports offerings for your turf</Text>
      </View>

      {/* Quick Add Popular Sports */}
      {!showForm && sports.length === 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick Add Popular Sports</Text>
          <View style={styles.quickAddGrid}>
            {commonSports.map((sport, idx) => (
              <TouchableOpacity
                key={idx}
                style={styles.quickAddCard}
                onPress={() => quickAddSport(sport)}
              >
                <Text style={styles.quickAddIcon}>{sport.icon}</Text>
                <Text style={styles.quickAddName}>{sport.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {/* Add/Edit Button */}
      {!showForm && (
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => setShowForm(true)}
        >
          <Text style={styles.addButtonText}>+ Add Custom Sport</Text>
        </TouchableOpacity>
      )}

      {/* Form */}
      {showForm && (
        <View style={styles.section}>
          <View style={styles.formHeader}>
            <Text style={styles.sectionTitle}>
              {editingId ? 'Edit Sport' : 'Add New Sport'}
            </Text>
            <TouchableOpacity onPress={resetForm}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>

          {/* Icon Selector */}
          <Text style={styles.label}>Icon</Text>
          <View style={styles.iconGrid}>
            {sportIcons.map((emoji) => (
              <TouchableOpacity
                key={emoji}
                style={[styles.iconButton, icon === emoji && styles.iconButtonSelected]}
                onPress={() => setIcon(emoji)}
              >
                <Text style={styles.iconEmoji}>{emoji}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Name */}
          <Text style={styles.label}>Sport Name *</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="e.g., Football, Cricket"
            placeholderTextColor="#5d7b91"
          />

          {/* Description */}
          <Text style={styles.label}>Description</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={description}
            onChangeText={setDescription}
            placeholder="Brief description of the sport"
            placeholderTextColor="#5d7b91"
            multiline
            numberOfLines={3}
          />

          {/* Team Size */}
          <Text style={styles.label}>Team Size</Text>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.smallLabel}>Min Players</Text>
              <TextInput
                style={styles.input}
                value={teamSizeMin}
                onChangeText={setTeamSizeMin}
                keyboardType="numeric"
                placeholder="5"
                placeholderTextColor="#5d7b91"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.smallLabel}>Max Players</Text>
              <TextInput
                style={styles.input}
                value={teamSizeMax}
                onChangeText={setTeamSizeMax}
                keyboardType="numeric"
                placeholder="11"
                placeholderTextColor="#5d7b91"
              />
            </View>
          </View>

          {/* Duration Settings */}
          <Text style={styles.label}>Booking Duration (minutes)</Text>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.smallLabel}>Default</Text>
              <TextInput
                style={styles.input}
                value={defaultDuration}
                onChangeText={setDefaultDuration}
                keyboardType="numeric"
                placeholder="60"
                placeholderTextColor="#5d7b91"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.smallLabel}>Min</Text>
              <TextInput
                style={styles.input}
                value={minDuration}
                onChangeText={setMinDuration}
                keyboardType="numeric"
                placeholder="30"
                placeholderTextColor="#5d7b91"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.smallLabel}>Max</Text>
              <TextInput
                style={styles.input}
                value={maxDuration}
                onChangeText={setMaxDuration}
                keyboardType="numeric"
                placeholder="120"
                placeholderTextColor="#5d7b91"
              />
            </View>
          </View>

          {/* Split Pricing */}
          <View style={styles.switchRow}>
            <Text style={styles.label}>Enable Split Pricing (Half/Full)</Text>
            <Switch
              value={splitPricing}
              onValueChange={setSplitPricing}
              trackColor={{ false: '#275372', true: '#1976d2' }}
              thumbColor="#fff"
            />
          </View>

          {/* Pricing */}
          <Text style={styles.label}>Default Pricing (₹)</Text>
          {splitPricing ? (
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.smallLabel}>Half Price</Text>
                <TextInput
                  style={styles.input}
                  value={defaultPriceHalf}
                  onChangeText={setDefaultPriceHalf}
                  keyboardType="numeric"
                  placeholder="300"
                  placeholderTextColor="#5d7b91"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.smallLabel}>Full Price</Text>
                <TextInput
                  style={styles.input}
                  value={defaultPriceFull}
                  onChangeText={setDefaultPriceFull}
                  keyboardType="numeric"
                  placeholder="500"
                  placeholderTextColor="#5d7b91"
                />
              </View>
            </View>
          ) : (
            <TextInput
              style={styles.input}
              value={defaultPrice}
              onChangeText={setDefaultPrice}
              keyboardType="numeric"
              placeholder="500"
              placeholderTextColor="#5d7b91"
            />
          )}

          {/* Rules */}
          <Text style={styles.label}>Rules (one per line)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={rules}
            onChangeText={setRules}
            placeholder="No metal studs allowed&#10;Shin guards mandatory&#10;Fair play expected"
            placeholderTextColor="#5d7b91"
            multiline
            numberOfLines={4}
          />

          {/* Equipment */}
          <Text style={styles.label}>Equipment Provided (one per line)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={equipment}
            onChangeText={setEquipment}
            placeholder="Football&#10;Bibs&#10;Cones"
            placeholderTextColor="#5d7b91"
            multiline
            numberOfLines={3}
          />

          {/* Active Status */}
          <View style={styles.switchRow}>
            <Text style={styles.label}>Active</Text>
            <Switch
              value={active}
              onValueChange={setActive}
              trackColor={{ false: '#275372', true: '#1976d2' }}
              thumbColor="#fff"
            />
          </View>

          {/* Save Button */}
          <TouchableOpacity
            style={[styles.saveButton, loading && styles.saveButtonDisabled]}
            onPress={saveSport}
            disabled={loading}
          >
            <Text style={styles.saveButtonText}>
              {loading ? 'Saving...' : editingId ? 'Update Sport' : 'Add Sport'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Sports List */}
      {!showForm && sports.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Your Sports ({sports.length})</Text>
          {sports.map((sport) => (
            <View key={sport._id} style={styles.sportCard}>
              <View style={styles.sportHeader}>
                <View style={styles.sportTitleRow}>
                  <Text style={styles.sportIcon}>{sport.icon}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sportName}>{sport.name}</Text>
                    <Text style={styles.sportMeta}>
                      {sport.teamSize?.min}-{sport.teamSize?.max} players • {sport.defaultDuration} min
                    </Text>
                  </View>
                  <View style={[styles.badge, sport.active ? styles.badgeActive : styles.badgeInactive]}>
                    <Text style={styles.badgeText}>{sport.active ? 'Active' : 'Inactive'}</Text>
                  </View>
                </View>
              </View>

              {sport.description && (
                <Text style={styles.sportDescription}>{sport.description}</Text>
              )}

              {sport.splitPricingEnabled ? (
                <Text style={styles.sportPrice}>
                  Half: ₹{sport.defaultPriceHalf || '—'} • Full: ₹{sport.defaultPriceFull || '—'}
                </Text>
              ) : (
                <Text style={styles.sportPrice}>₹{sport.defaultPrice || '—'} per booking</Text>
              )}

              {sport.rules && sport.rules.length > 0 && (
                <View style={styles.sportRules}>
                  <Text style={styles.sportRulesTitle}>Rules:</Text>
                  {sport.rules.map((rule, idx) => (
                    <Text key={idx} style={styles.sportRule}>• {rule}</Text>
                  ))}
                </View>
              )}

              <View style={styles.sportActions}>
                <TouchableOpacity
                  style={styles.actionButton}
                  onPress={() => toggleSportStatus(sport)}
                >
                  <Text style={styles.actionButtonText}>
                    {sport.active ? 'Deactivate' : 'Activate'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionButton, styles.actionButtonEdit]}
                  onPress={() => editSport(sport)}
                >
                  <Text style={styles.actionButtonText}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionButton, styles.actionButtonDelete]}
                  onPress={() => deleteSport(sport._id)}
                >
                  <Text style={styles.actionButtonText}>Delete</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}

      {loading && sports.length === 0 && (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#1976d2" />
        </View>
      )}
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
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#e1f5fe',
    marginBottom: 12,
  },
  formHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  cancelText: {
    color: '#ef5350',
    fontSize: 14,
    fontWeight: '600',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#bcd3e6',
    marginTop: 12,
    marginBottom: 6,
  },
  smallLabel: {
    fontSize: 11,
    color: '#90a4ae',
    marginBottom: 4,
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
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  iconButton: {
    width: 50,
    height: 50,
    borderWidth: 2,
    borderColor: '#275372',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonSelected: {
    borderColor: '#1976d2',
    backgroundColor: '#1976d220',
  },
  iconEmoji: {
    fontSize: 24,
  },
  saveButton: {
    backgroundColor: '#1976d2',
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 20,
  },
  saveButtonDisabled: {
    opacity: 0.5,
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  addButton: {
    backgroundColor: '#1976d2',
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 16,
  },
  addButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  quickAddGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  quickAddCard: {
    width: '22%',
    aspectRatio: 1,
    backgroundColor: '#17364d',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#275372',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  quickAddIcon: {
    fontSize: 32,
    marginBottom: 4,
  },
  quickAddName: {
    fontSize: 10,
    color: '#e1f5fe',
    textAlign: 'center',
    fontWeight: '600',
  },
  sportCard: {
    backgroundColor: '#17364d',
    borderRadius: 8,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#275372',
  },
  sportHeader: {
    marginBottom: 8,
  },
  sportTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sportIcon: {
    fontSize: 32,
  },
  sportName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#e1f5fe',
  },
  sportMeta: {
    fontSize: 12,
    color: '#90a4ae',
    marginTop: 2,
  },
  sportDescription: {
    fontSize: 13,
    color: '#bcd3e6',
    marginBottom: 8,
    lineHeight: 18,
  },
  sportPrice: {
    fontSize: 14,
    fontWeight: '600',
    color: '#4fc3f7',
    marginBottom: 8,
  },
  sportRules: {
    backgroundColor: '#0f2537',
    padding: 10,
    borderRadius: 6,
    marginBottom: 12,
  },
  sportRulesTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#bcd3e6',
    marginBottom: 4,
  },
  sportRule: {
    fontSize: 11,
    color: '#90a4ae',
    marginTop: 2,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeActive: {
    backgroundColor: '#4caf5020',
  },
  badgeInactive: {
    backgroundColor: '#ef535020',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4caf50',
  },
  sportActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  actionButton: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#1976d2',
    borderRadius: 6,
    alignItems: 'center',
  },
  actionButtonEdit: {
    backgroundColor: '#ff9800',
  },
  actionButtonDelete: {
    backgroundColor: '#ef5350',
  },
  actionButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  loadingContainer: {
    padding: 40,
    alignItems: 'center',
  },
});
