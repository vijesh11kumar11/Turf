import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL, API_TIMEOUT } from '../config/env';

// Create a shared axios instance
export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: API_TIMEOUT,
});

// Attach Authorization header when token available
api.interceptors.request.use(async (config) => {
  try {
    const token = await AsyncStorage.getItem('authToken');
    if (token && token !== 'null') {
      config.headers = config.headers || {};
      (config.headers as any).Authorization = `Bearer ${token}`;
    }
  } catch {}
  return config;
});

export default api;

// Global response interceptor for auth errors
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    if (error?.response?.status === 401) {
      try {
        // Clear common auth-related keys; navigation handling can be done by callers
        await AsyncStorage.multiRemove([
          'authToken',
          'userPhone',
          'userRole',
          'username',
          'currentScreen',
          'bio',
          'profilePhoto',
          'hasSeenWelcome',
        ]);
        // Optional: emit an event or flag for UI to redirect; left to app layer
        // console.log('API 401: cleared auth storage');
      } catch {}
    }
    return Promise.reject(error);
  }
);
