import React, { useState } from 'react';
import {
  View,
  TextInput,
  Button,
  StyleSheet,
  Text,
  Alert,
  TouchableOpacity,
} from 'react-native';
import * as Location from 'expo-location';
import * as DocumentPicker from 'expo-document-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types/navigation';
import { API_BASE_URL } from '../config/env';

type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'OwnerDetails'>;
const OwnerDetailsScreen = () => {
  const navigation = useNavigation<NavigationProp>();

  const [username, setUsername] = useState('');
  const [turfName, setTurfName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [address, setAddress] = useState('');
  const [gstDoc, setGstDoc] = useState<any>(null);
  const [landDoc, setLandDoc] = useState<any>(null);
  const [loadingLocation, setLoadingLocation] = useState(false);

  const pickDocument = async (type: 'gst' | 'land') => {
    const result = await DocumentPicker.getDocumentAsync({
      type: 'application/pdf',
      copyToCacheDirectory: true,
    });

    if (result.assets && result.assets.length > 0) {
      const selectedDoc = result.assets[0];
      if (!selectedDoc.name.endsWith('.pdf')) {
        Alert.alert('Invalid File', 'Only PDF documents are allowed.');
        return;
      }

      if (type === 'gst') setGstDoc(selectedDoc);
      else setLandDoc(selectedDoc);
    }
  };

  const fetchLocation = async () => {
    try {
      setLoadingLocation(true);
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission denied', 'Location access is needed');
        return;
      }

      const location = await Location.getCurrentPositionAsync({});
      const addr = await Location.reverseGeocodeAsync({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      });

      const formatted =
        addr[0]?.name +
        ', ' +
        addr[0]?.street +
        ', ' +
        addr[0]?.city +
        ', ' +
        addr[0]?.region;

      setAddress(formatted);
    } catch (error) {
      Alert.alert('Error', 'Unable to fetch location');
    } finally {
      setLoadingLocation(false);
    }
  };

  const handleSubmit = async () => {
    if (!username || !turfName || !email || !password || !address || !gstDoc || !landDoc) {
      Alert.alert('Missing Info', 'Please fill all fields and upload documents');
      return;
    }

    const token = await AsyncStorage.getItem('authToken');
    
    // 🐛 Debug: Log the token being used
    console.log('🔑 OwnerDetails - Token being used:', token);
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        console.log('🔑 OwnerDetails - Token payload:', payload);
      } catch (e) {
        console.log('🔑 OwnerDetails - Could not decode token');
      }
    }

    const formData = new FormData();
    formData.append('username', username);
    formData.append('turfName', turfName);
    formData.append('email', email);
    formData.append('password', password);
    formData.append('address', address);

    if (gstDoc.uri && gstDoc.name) {
      if (gstDoc.uri.startsWith('data:')) {
        const response = await fetch(gstDoc.uri);
        const blob = await response.blob();
        formData.append('gstDoc', blob, gstDoc.name);
      } else {
        formData.append('gstDoc', {
          uri: gstDoc.uri,
          name: gstDoc.name,
          type: 'application/pdf',
        } as any);
      }
    }

    if (landDoc.uri && landDoc.name) {
      if (landDoc.uri.startsWith('data:')) {
        const response = await fetch(landDoc.uri);
        const blob = await response.blob();
        formData.append('landDoc', blob, landDoc.name);
      } else {
        formData.append('landDoc', {
          uri: landDoc.uri,
          name: landDoc.name,
          type: 'application/pdf',
        } as any);
      }
    }

    console.log('--- Form Data Preview ---');
    console.log('Username:', username);
    console.log('Turf Name:', turfName);
    console.log('Email:', email);
    console.log('Address:', address);
    console.log('GST Doc:', gstDoc?.name);
    console.log('Land Doc:', landDoc?.name);
    console.log('-------------------------');

    try {
      const res = await axios.post(`${API_BASE_URL}/owner/profile-setup`, formData, {
  headers: {
    'Content-Type': 'multipart/form-data',
    Authorization: `Bearer ${token}`,
  },
});

const ownerId = res.data.ownerId; // ✅ must be returned from backend

if (!ownerId) {
  Alert.alert('Error', 'Owner ID missing from server response');
  return;
}

Alert.alert('Success', 'Profile submitted for verification');

// ✅ Pass ownerId in route params
navigation.reset({
  index: 0,
  routes: [{ name: 'TurfProfileView', params: { ownerId: res.data.ownerId } }],
});


    } catch (err: any) {
      console.error('Upload error:', err.response?.data || err.message);
      Alert.alert('Error', err.response?.data?.error || 'Submission failed');
    }
  };

  return (
    <View style={styles.container}>
      {/* Back Button Header */}
      <View style={styles.backHeader}>
        <TouchableOpacity 
          style={styles.backButton} 
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backButtonText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Owner Profile Setup</Text>
        <View style={styles.headerSpacer} />
      </View>
      
      <Text style={styles.title}>Complete Turf Owner Profile</Text>

      <TextInput style={styles.input} placeholder="Username" value={username} onChangeText={setUsername} />
      <TextInput style={styles.input} placeholder="Turf Name" value={turfName} onChangeText={setTurfName} />
      <TextInput style={styles.input} placeholder="Email" value={email} onChangeText={setEmail} keyboardType="email-address" />
      <TextInput style={styles.input} placeholder="Password" value={password} onChangeText={setPassword} secureTextEntry />
      <TextInput style={styles.input} placeholder="Manual Address or Use Location Button" value={address} onChangeText={setAddress} />

      <Button title={loadingLocation ? 'Locating...' : '📍 Use Current Location'} onPress={fetchLocation} disabled={loadingLocation} />

      <View style={styles.uploadRow}>
        <TouchableOpacity onPress={() => pickDocument('gst')} style={styles.uploadButton}>
          <Text>{gstDoc ? `GST: ${gstDoc.name}` : 'Upload GST (PDF)'}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => pickDocument('land')} style={styles.uploadButton}>
          <Text>{landDoc ? `Land: ${landDoc.name}` : 'Upload Land (PDF)'}</Text>
        </TouchableOpacity>
      </View>

      <Button title="Submit for Verification" onPress={handleSubmit} />
    </View>
  );
};

export default OwnerDetailsScreen;

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, justifyContent: 'center' },
  backHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 12,
    backgroundColor: '#f8f9fa',
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
  },
  backButton: {
    padding: 8,
  },
  backButtonText: {
    fontSize: 16,
    color: '#007AFF',
    fontWeight: '500',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  headerSpacer: {
    width: 60,
  },
  title: { fontSize: 20, fontWeight: 'bold', marginBottom: 20, alignSelf: 'center' },
  input: { borderWidth: 1, borderColor: '#ccc', marginBottom: 12, padding: 10, borderRadius: 5 },
  uploadRow: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 20 },
  uploadButton: { padding: 10, backgroundColor: '#eee', borderRadius: 6 },
});
