// @ts-nocheck
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { useChatMessages } from '../hooks/useChatMessages';

jest.mock('../services/api', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const api = require('../services/api').default;
const AsyncStorage = require('@react-native-async-storage/async-storage');

function HookHarness({ chatId, onReady }: any) {
  const hook = useChatMessages(chatId);
  onReady?.(hook);
  return null;
}

describe('useChatMessages', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    AsyncStorage.clear();
  });

  test('resolves ownerId and fetches messages; sendMessage success appends', async () => {
    await AsyncStorage.setItem('ownerId', 'owner123');
    api.get.mockResolvedValueOnce({ data: { messages: [{ _id: 'm1', sender: { _id: 'u1', username: 'A' }, content: 'Hi', messageType: 'text', timestamp: 't', read: true }] } });
    api.post.mockResolvedValueOnce({ data: { success: true, message: { _id: 'm2', sender: { _id: 'owner123', username: 'You' }, content: 'Yo', messageType: 'text', timestamp: 't2', read: false } } });

    let hookRef: any;
    await act(async () => {
      TestRenderer.create(React.createElement(HookHarness, { chatId: 'chat42', onReady: (h: any) => (hookRef = h) }));
    });

    // Initial fetch
    await act(async () => {
      // advance timers triggers polling fetch in hook
      jest.advanceTimersByTime(0);
    });

    expect(hookRef.ownerId).toBe('owner123');
    // loading eventually false after fetchMessages
    await act(async () => {
      // simulate immediate message fetch complete
    });
    expect(hookRef.loading).toBe(false);
    expect(hookRef.messages).toHaveLength(1);

    // Send message success appends
    let result: any;
    await act(async () => {
      result = await hookRef.sendMessage('Hello');
    });
    expect(result).toBe(true);
    expect(hookRef.messages).toHaveLength(2);
  });

  test('sendMessage failure returns false and does not mutate', async () => {
    await AsyncStorage.setItem('ownerId', 'owner123');
    api.get.mockResolvedValueOnce({ data: { messages: [] } });
    api.post.mockRejectedValueOnce(new Error('netfail'));

    let hookRef: any;
    await act(async () => {
      TestRenderer.create(React.createElement(HookHarness, { chatId: 'chat42', onReady: (h: any) => (hookRef = h) }));
    });
    await act(async () => { jest.advanceTimersByTime(0); });
    expect(hookRef.messages).toHaveLength(0);

    const ok = await hookRef.sendMessage('oops');
    expect(ok).toBe(false);
    expect(hookRef.messages).toHaveLength(0);
  });
});
