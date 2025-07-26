import React, { useState } from 'react';
import { View, TextInput, Button, StyleSheet, Text, Alert } from 'react-native';
import axios from 'axios';
import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { RootStackParamList } from '../types/navigation';
import { API_BASE_URL } from '../config/env';
import AsyncStorage from '@react-native-async-storage/async-storage';

type LoginScreenNavProp = NativeStackNavigationProp<RootStackParamList, 'Login'>;
type LoginScreenRouteProp = RouteProp<RootStackParamList, 'Login'>;

const LoginScreen = () => {
  const [phone, setPhone] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [gst, setGst] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [otpSent, setOtpSent] = useState(false); // To track if OTP is sent
  const [usernameError, setUsernameError] = useState('');
  const [loginInput, setLoginInput] = useState(''); // For login username/phone input

  const navigation = useNavigation<LoginScreenNavProp>();
  const route = useRoute<LoginScreenRouteProp>();
  const { role } = route.params;

  // Username validation check

const handleUsernameChange = async (text: string) => {
  setUsername(text);
  if (text) {
    try {
      const response = await axios.get(`${API_BASE_URL}/auth/check-username/${text}`);
      setUsernameError('');
    } catch (err) {
      setUsernameError('Username already taken');
    }
  } else {
    setUsernameError('');
  }
};

const handleSendOtp = async () => {
  if (!phone || !username || !email || !password || !confirmPassword) {
    return Alert.alert('Error', 'All fields are required');
  }
  if (password !== confirmPassword) {
    return Alert.alert('Error', 'Passwords do not match');
  }
  if (role === 'owner' && !gst) {
    return Alert.alert('Error', 'GST is required for Turf Owner');
  }
  if (usernameError) {
    return Alert.alert('Error', 'Please choose a valid username');
  }

  try {
    const response = await axios.post(`${API_BASE_URL}/auth/send-otp`, { phone });
    setOtpSent(true); // Set OTP sent flag
    navigation.navigate('Otp', { 
      phone, 
      role, 
      username, 
      email, 
      password, 
      confirmPassword,
      gst 
    });
  } catch (err: any) {
    const errorMessage = err?.response?.data?.error || 'Failed to send OTP';
    Alert.alert('Error', errorMessage);
  }
};



  const handleLogin = async () => {
    if (!loginInput) {
      return Alert.alert('Error', 'Please provide phone number or username');
    }
    if (!password) {
      return Alert.alert('Error', 'Password is required');
    }

    try {
      // Detect if input is phone number (all digits) or username
      const isPhoneNumber = /^\d+$/.test(loginInput);
      const loginData = { 
        password,
        ...(isPhoneNumber ? { phone: loginInput } : { username: loginInput })
      };

      const response = await axios.post(`${API_BASE_URL}/auth/login`, loginData);
      const token = response.data.token;
      const userInfo = response.data.user; // Get user info from response
      
      // Save all authentication data
      await AsyncStorage.setItem('authToken', token);
      await AsyncStorage.setItem('userPhone', userInfo.phone);
      await AsyncStorage.setItem('userRole', userInfo.role);
      await AsyncStorage.setItem('username', userInfo.username);
      
      console.log('LoginScreen - Saved auth data:', {
        token: token ? 'exists' : 'null',
        phone: userInfo.phone,
        role: userInfo.role,
        username: userInfo.username
      });
      
      // Fetch additional profile data (bio, profile photo)
      try {
        const profileResponse = await axios.get(`${API_BASE_URL}/user/profile`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        
        if (profileResponse.data.success) {
          const { bio, profilePhoto } = profileResponse.data.user;
          
          // Save profile data to AsyncStorage
          await AsyncStorage.setItem('bio', bio || '');
          if (profilePhoto) {
            const fullPhotoUrl = profilePhoto.startsWith('http') 
              ? profilePhoto 
              : `${API_BASE_URL}${profilePhoto}`;
            await AsyncStorage.setItem('profilePhoto', fullPhotoUrl);
          }
          
          console.log('LoginScreen - Fetched and saved profile data:', {
            bio: bio || 'empty',
            profilePhoto: profilePhoto || 'empty'
          });
        }
      } catch (profileErr: any) {
        console.log('LoginScreen - Could not fetch profile data (user might not have set up profile yet):', profileErr.response?.data?.error || profileErr.message);
        // Don't block login if profile fetch fails
      }
      
      navigation.reset({ index: 0, routes: [{ name: 'Welcome' }] });
    } catch (err: any) { // Explicitly declare error as 'any' to avoid TypeScript error
      Alert.alert('Error', err.response?.data?.error || 'Failed to login');
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{isRegistering ? 'Register' : 'Login'}</Text>

      {isRegistering ? (
        <>
          <TextInput
            style={styles.input}
            placeholder="Phone Number"
            keyboardType="phone-pad"
            value={phone}
            onChangeText={setPhone}
          />
          <TextInput
            style={styles.input}
            placeholder="Username"
            value={username}
            onChangeText={handleUsernameChange}
          />
          {usernameError && <Text style={styles.error}>{usernameError}</Text>}
          <TextInput
            style={styles.input}
            placeholder="Email"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <TextInput
            style={styles.input}
            placeholder="Password"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
          <TextInput
            style={styles.input}
            placeholder="Confirm Password"
            secureTextEntry
            value={confirmPassword}
            onChangeText={setConfirmPassword}
          />
          {role === 'owner' && (
            <TextInput
              style={styles.input}
              placeholder="GST Number"
              value={gst}
              onChangeText={setGst}
            />
          )}
          <Button title="Send OTP" onPress={handleSendOtp} disabled={usernameError !== '' || otpSent} />
        </>
      ) : (
        <>
          <TextInput
            style={styles.input}
            placeholder="Username or Phone Number"
            value={loginInput}
            onChangeText={setLoginInput}
          />
          <TextInput
            style={styles.input}
            placeholder="Password"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
          <Button title="Login" onPress={handleLogin} />
        </>
      )}

      <Button
        title={isRegistering ? 'Already have an account? Login' : 'Need an account? Register'}
        onPress={() => setIsRegistering(!isRegistering)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 30 },
  title: { fontSize: 20, fontWeight: 'bold', marginBottom: 20, textAlign: 'center' },
  input: { borderWidth: 1, borderColor: '#ccc', padding: 10, marginBottom: 12, borderRadius: 5 },
  error: { color: 'red', fontSize: 12, marginBottom: 10 },
});

export default LoginScreen;