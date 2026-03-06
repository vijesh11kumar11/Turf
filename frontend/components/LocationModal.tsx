import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../services/api';

interface LocationModalProps {
  visible: boolean;
  onLocationSaved: (city: string) => void;
}

const LocationModal: React.FC<LocationModalProps> = ({ visible, onLocationSaved }) => {
  const [city, setCity] = useState('');
  const [detecting, setDetecting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<'choose' | 'input'>('choose');

  const reverseGeocodeNominatim = async (latitude: number, longitude: number): Promise<string> => {
    // zoom=8 = district/county level — gives city/district name without street/neighbourhood noise
    const resp = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json&zoom=8`,
      { headers: { 'Accept-Language': 'en', 'User-Agent': 'TurfBookingApp/1.0' } }
    );
    const data = await resp.json();
    const addr = data?.address || {};
    // city → town → municipality → county (strip " District" / " Governorate" suffix)
    const raw =
      addr.city ||
      addr.town ||
      addr.municipality ||
      addr.county ||
      addr.state_district ||
      '';
    // Remove common suffixes so we get plain "Coimbatore" not "Coimbatore District"
    return raw.replace(/\s+(district|governorate|county|division|tehsil)$/i, '').trim();
  };

  const handleDetect = async () => {
    try {
      setDetecting(true);

      if (Platform.OS === 'web') {
        // Web: use browser Geolocation API + Nominatim reverse geocoding
        const position = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 10000 })
        );
        const { latitude, longitude } = position.coords;
        const detectedCity = await reverseGeocodeNominatim(latitude, longitude);
        setCity(detectedCity);
      } else {
        // Native (iOS / Android): use expo-location
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission denied', 'Location permission is required to detect your city automatically. Please enter your city manually.');
          setMode('input');
          return;
        }
        const coords = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const { latitude, longitude } = coords.coords;

        // Try expo reverse geocoding first, fall back to Nominatim if empty
        let detectedCity = '';
        try {
          const [result] = await Location.reverseGeocodeAsync({ latitude, longitude });
          detectedCity = result?.city || result?.subregion || result?.region || '';
        } catch { /* ignore */ }

        if (!detectedCity) {
          detectedCity = await reverseGeocodeNominatim(latitude, longitude);
        }
        setCity(detectedCity);
      }

      setMode('input');
    } catch {
      Alert.alert('Error', 'Could not detect location. Please enter your city manually.');
      setMode('input');
    } finally {
      setDetecting(false);
    }
  };

  const handleContinue = async () => {
    const trimmed = city.trim();
    if (!trimmed) return;
    try {
      setSaving(true);
      await api.patch('/user/location', { location: trimmed });
      await AsyncStorage.setItem('userLocation', trimmed);
      onLocationSaved(trimmed);
    } catch {
      Alert.alert('Error', 'Failed to save location. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="fade" transparent={false} statusBarTranslucent>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.content}>
          <Text style={styles.title}>Select Your Location</Text>
          <Text style={styles.subtitle}>
            This helps us show you relevant turfs and content nearby.
          </Text>

          {mode === 'choose' ? (
            <View style={styles.choiceContainer}>
              <TouchableOpacity
                style={styles.detectButton}
                onPress={handleDetect}
                disabled={detecting}
              >
                {detecting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.detectButtonText}>📍 Detect Automatically</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.manualButton}
                onPress={() => setMode('input')}
              >
                <Text style={styles.manualButtonText}>✏️ Enter Manually</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.inputContainer}>
              <TextInput
                style={styles.input}
                placeholder="e.g. Coimbatore, Chennai, Bangalore"
                placeholderTextColor="#90a4ae"
                value={city}
                onChangeText={setCity}
                autoFocus
                autoCapitalize="words"
              />

              <TouchableOpacity
                style={[styles.continueButton, !city.trim() && styles.continueButtonDisabled]}
                onPress={handleContinue}
                disabled={!city.trim() || saving}
              >
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.continueButtonText}>Continue</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity style={styles.backLink} onPress={() => setMode('choose')}>
                <Text style={styles.backLinkText}>← Back</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a1929',
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    width: '90%',
    maxWidth: 400,
    backgroundColor: '#10293d',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#e1f5fe',
    textAlign: 'center',
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 14,
    color: '#90a4ae',
    textAlign: 'center',
    marginBottom: 28,
    lineHeight: 20,
  },
  choiceContainer: {
    width: '100%',
    gap: 14,
  },
  detectButton: {
    backgroundColor: '#1976d2',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  detectButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  manualButton: {
    backgroundColor: '#17364d',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#275372',
  },
  manualButtonText: {
    color: '#e1f5fe',
    fontSize: 16,
    fontWeight: '600',
  },
  inputContainer: {
    width: '100%',
  },
  input: {
    backgroundColor: '#17364d',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#275372',
    color: '#e1f5fe',
    fontSize: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 16,
  },
  continueButton: {
    backgroundColor: '#1976d2',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 12,
  },
  continueButtonDisabled: {
    backgroundColor: '#17364d',
    borderColor: '#275372',
    borderWidth: 1,
  },
  continueButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  backLink: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  backLinkText: {
    color: '#90a4ae',
    fontSize: 14,
  },
});

export default LocationModal;
