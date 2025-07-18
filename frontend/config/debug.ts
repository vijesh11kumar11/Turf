// Environment debugging utility
// Use this to check what environment variables are being loaded

import config, { API_BASE_URL, API_TIMEOUT } from './env';

export const debugEnvironment = () => {
  console.log('=== Environment Configuration Debug ===');
  console.log('API_BASE_URL:', API_BASE_URL);
  console.log('API_TIMEOUT:', API_TIMEOUT);
  console.log('__DEV__:', __DEV__);
  console.log('Full config:', config);
  console.log('=== End Debug ===');
};

export const getEnvironmentInfo = () => {
  return {
    API_BASE_URL,
    API_TIMEOUT,
    isDevelopment: __DEV__,
    config
  };
};

// Auto-debug in development mode
if (__DEV__) {
  debugEnvironment();
}
