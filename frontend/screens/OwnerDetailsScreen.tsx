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
import api from '../services/api';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types/navigation';
import { appendFormFile } from '../utils/upload';

type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'OwnerDetails'>;
const OwnerDetailsScreen = () => {
  const navigation = useNavigation<NavigationProp>();

  const [gstNumber, setGstNumber] = useState('');
  const [turfName, setTurfName] = useState(''); // optional edit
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
    if (!gstNumber || !address || !gstDoc || !landDoc) {
      Alert.alert('Missing Info', 'GST number, address and both documents are required');
      return;
    }

    const formData = new FormData();
    formData.append('gstNumber', gstNumber);
    if (turfName) formData.append('turfName', turfName);
    formData.append('address', address);

    if (gstDoc?.uri && gstDoc?.name) {
      await appendFormFile(formData, 'gstDoc', gstDoc.uri, { name: gstDoc.name, type: 'application/pdf' });
    }

    if (landDoc?.uri && landDoc?.name) {
      await appendFormFile(formData, 'landDoc', landDoc.uri, { name: landDoc.name, type: 'application/pdf' });
    }

    if (__DEV__) {
      console.log('Submitting owner profile setup');
    }

    try {
      const res = await api.post(`/owner/profile-setup`, formData);
      const ownerId = res.data.ownerId;
      if (!ownerId) {
        Alert.alert('Error', 'Owner ID missing from server response');
        return;
      }
      if(res.data?.owner?.profileCompleted){
        await AsyncStorage.setItem('ownerProfileCompleted','true');
      }
      Alert.alert('Success', 'Profile submitted for verification');
      navigation.reset({ index: 0, routes: [{ name: 'TurfProfileView', params: { ownerId } }] });


    } catch (err: any) {
      if (__DEV__) console.error('Upload error:', err.response?.data || err.message);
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

  <TextInput
    style={styles.input}
    placeholder="GST Number (required for verification)"
    value={gstNumber}
    onChangeText={setGstNumber}
  />
  <Text style={styles.helperText}>Provide the registered GST number for your facility. This can be added/updated later if needed.</Text>
  <TextInput style={styles.input} placeholder="Turf Name (optional)" value={turfName} onChangeText={setTurfName} />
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
      <View style={{ height: 12 }} />
  <TouchableOpacity onPress={async () => { await AsyncStorage.setItem('ownerProfileCompleted','false'); navigation.reset({ index:0, routes:[{ name:'OwnerWelcome'}] })}} style={styles.skipButton}>
        <Text style={styles.skipButtonText}>Skip for Now →</Text>
      </TouchableOpacity>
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
  skipButton: { alignSelf:'center', paddingVertical:10, paddingHorizontal:20 },
  skipButtonText: { color:'#007AFF', fontSize:16, fontWeight:'600' }
  ,helperText:{ fontSize:12, color:'#555', marginTop:-6, marginBottom:12 }
});
