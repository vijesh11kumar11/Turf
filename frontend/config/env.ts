// Environment configuration for the app
// This file handles different environments (development, production, etc.)

// Fallback configuration for different environments
const ENV = {
  development: {
    API_BASE_URL: 'http://localhost:5000',
    API_TIMEOUT: 10000,
  },
  production: {
    API_BASE_URL: 'https://your-production-api-url.com',
    API_TIMEOUT: 15000,
  },
  staging: {
    API_BASE_URL: 'https://your-staging-api-url.com',
    API_TIMEOUT: 12000,
  },
};

// Get environment variables from process.env (Expo supports EXPO_PUBLIC_ prefixed vars)
const getEnvVar = (key: string, fallback?: string) => {
  return process.env[`EXPO_PUBLIC_${key}`] || fallback;
};

// Determine current environment
const getCurrentEnvironment = () => {
  const nodeEnv = getEnvVar('NODE_ENV', __DEV__ ? 'development' : 'production');
  return nodeEnv as keyof typeof ENV;
};

const currentEnv = getCurrentEnvironment();
const fallbackConfig = ENV[currentEnv] || ENV.development;

// Resolve API base with support for legacy EXPO_PUBLIC_API_BASE as a fallback
const apiBaseFromEnv =
  process.env.EXPO_PUBLIC_API_BASE_URL ||
  // Legacy variable name support
  (process.env as any).EXPO_PUBLIC_API_BASE ||
  undefined;

// Create configuration object with environment variables or fallbacks
const config = {
  API_BASE_URL: apiBaseFromEnv || getEnvVar('API_BASE_URL', fallbackConfig.API_BASE_URL),
  API_TIMEOUT: parseInt(getEnvVar('API_TIMEOUT', fallbackConfig.API_TIMEOUT.toString()), 10),
};

export default config;

// Export individual values for easier access
export const API_BASE_URL = config.API_BASE_URL;
export const API_TIMEOUT = config.API_TIMEOUT;
