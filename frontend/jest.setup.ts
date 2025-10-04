// @ts-nocheck
// Basic mocks for React Native environment in Jest
import 'react-native-gesture-handler/jestSetup';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

// Navigation focus hook default to true for tests
jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return {
    ...actual,
    useIsFocused: () => true,
  };
});

// Silence RN reanimated warning in tests
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));

// Mock timers to be controlled in tests where needed
jest.useFakeTimers();
