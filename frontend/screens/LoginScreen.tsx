import React, { useState } from 'react';
import { View, TextInput, Button, StyleSheet, Text, Alert } from 'react-native';
import axios from 'axios';
import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { RootStackParamList } from '../types/navigation';
import { API_BASE_URL } from '../config/env';

type LoginScreenNavProp = NativeStackNavigationProp<RootStackParamList, 'Login'>;
type LoginScreenRouteProp = RouteProp<RootStackParamList, 'Login'>;

const LoginScreen = () => {
  const [phone, setPhone] = useState('');
  const [gst, setGst] = useState('');
  const navigation = useNavigation<LoginScreenNavProp>();
  const route = useRoute<LoginScreenRouteProp>();
  const { role } = route.params;

  const handleSendOtp = async () => {
    if (!phone) return Alert.alert('Error', 'Phone is required');
    if (role === 'owner' && !gst) return Alert.alert('Error', 'GST is required for Turf Owner');

    try {
      await axios.post(`${API_BASE_URL}/auth/send-otp`, {
        phone,
        gst: role === 'owner' ? gst : undefined,
      });

      navigation.navigate('Otp', { phone, role });
    } catch (err) {
      const error = err as Error;
      Alert.alert('Error', error.message || 'Failed to send OTP');
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{role === 'owner' ? 'Turf Owner Login' : 'Normal User Login'}</Text>

      <TextInput
        style={styles.input}
        placeholder="Phone Number"
        keyboardType="phone-pad"
        value={phone}
        onChangeText={setPhone}
      />

      {role === 'owner' && (
        <TextInput
          style={styles.input}
          placeholder="GST Number"
          value={gst}
          onChangeText={setGst}
        />
      )}

      <Button title="Send OTP" onPress={handleSendOtp} />
    </View>
  );
};

export default LoginScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 30,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
  },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    padding: 10,
    marginBottom: 12,
    borderRadius: 5,
  },
});
