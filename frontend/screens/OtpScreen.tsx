
import React, { useState } from 'react';
import { View, TextInput, Button, StyleSheet, Alert, Text } from 'react-native';
import api from '../services/api';
import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types/navigation';
import { RouteProp } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';

type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'Otp'>;
type RouteProps = RouteProp<RootStackParamList, 'Otp'>;

const OtpScreen = () => {
  const [otp, setOtp] = useState('');
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<RouteProps>();
  const { phone, role, gst, username, email, password, confirmPassword } = route.params;

  const handleVerifyOtp = async () => {
    if (!otp) {
      Alert.alert('Missing', 'Please enter OTP');
      return;
    }

    try {
      const res = await api.post(`/auth/verify-otp`, {
        phone,
        otp,
        username,
        email,
        password,
        confirmPassword,
        role,
        gst: role === 'owner' ? gst : undefined,
      });

      const token = res.data.token;

      await AsyncStorage.setItem('authToken', token);
      await AsyncStorage.setItem('userPhone', phone);
      await AsyncStorage.setItem('userRole', role);

      if (role === 'owner') {
        navigation.reset({
          index: 0,
          routes: [{ name: 'OwnerDetails', params: { phone, role, gst } }],
        });
      } else {
        // ✅ Navigate to Welcome for normal user
        navigation.reset({
          index: 0,
          routes: [{ name: 'Welcome' }],
        });
      }
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || 'Please try again';
      const field = err.response?.data?.field;
      if (field === 'email' || field === 'username') {
        Alert.alert('Registration Failed', `${errorMsg}. Please go back and use a different ${field}.`);
      } else {
        Alert.alert('Invalid OTP', errorMsg);
      }
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Enter OTP sent to {phone}</Text>
      <TextInput
        style={styles.input}
        placeholder="Enter OTP"
        keyboardType="number-pad"
        value={otp}
        onChangeText={setOtp}
      />
      <Button title="Verify OTP" onPress={handleVerifyOtp} />
    </View>
  );
};

export default OtpScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    marginBottom: 12,
    textAlign: 'center',
  },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    marginBottom: 12,
    padding: 10,
    borderRadius: 5,
  },
});
