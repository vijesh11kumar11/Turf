import axios from 'axios';
import { API_BASE_URL, API_TIMEOUT } from '../config/env';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API = axios.create({
  baseURL: API_BASE_URL,
  timeout: API_TIMEOUT,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add response interceptor to handle authentication errors globally
API.interceptors.response.use(
  (response) => {
    return response;
  },
  async (error) => {
    if (error.response?.status === 401) {
      // Token is invalid or expired, clear auth data
  if(__DEV__) console.log('API - 401 error detected, clearing auth data');
      try {
        await AsyncStorage.multiRemove([
          'authToken', 
          'userPhone', 
          'userRole', 
          'username', 
          'currentScreen',
          'bio',
          'profilePhoto'
        ]);
      } catch (clearError) {
        console.error('Error clearing auth data:', clearError);
      }
    }
    
    // Don't throw error for failed API calls, just log them
  if(__DEV__) console.log('API Error:', error.response?.status, error.response?.data || error.message);
    return Promise.reject(error);
  }
);

export default API;
