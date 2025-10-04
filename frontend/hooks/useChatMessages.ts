import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import api from '../services/api';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type Message = {
  _id: string;
  sender: { _id: string; username: string };
  content: string;
  messageType: 'text' | 'shared_post';
  sharedPost?: {
    _id: string;
    mediaUrl: string;
    mediaType: 'image' | 'video';
    ownerId: { _id: string; username: string; profilePicture?: string; turf?: { logo?: string } };
    turfId: { _id: string; name: string };
    createdAt: string;
  };
  timestamp: string;
  read: boolean;
};

export function useChatMessages(chatId: string | undefined) {
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mountedRef = useRef(true);
  const isFocused = useIsFocused();

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Resolve ownerId from AsyncStorage (same behavior as screen)
  useEffect(() => {
    (async () => {
      const id = await AsyncStorage.getItem('ownerId');
      setOwnerId(id);
    })();
  }, []);

  const fetchMessages = useCallback(async () => {
    if (!ownerId || !chatId) return;
    try {
      const response = await api.get(`/chat/${ownerId}/chat/${chatId}/messages`);
      if (__DEV__) {
        console.log('Fetched messages:', response.data.messages?.length || 0);
      }
      if (mountedRef.current) {
        setMessages(response.data.messages || []);
      }
    } catch (error) {
      console.error('Error fetching messages:', error);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [ownerId, chatId]);

  // Polling setup identical cadence (3s)
  useEffect(() => {
    // Start/pause polling based on focus state
    if (!ownerId || !chatId || !isFocused) {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
      return;
    }
    fetchMessages();
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(fetchMessages, 3000);
    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [ownerId, chatId, fetchMessages, isFocused]);

  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || !ownerId || !chatId || sending) return false;
    const messageContent = text.trim();
    setSending(true);
    try {
      const response = await api.post(`/chat/${ownerId}/chat/${chatId}/message`, { content: messageContent });
      if (response.data.success) {
        const newMsg = response.data.message as Message;
        if (mountedRef.current) {
          setMessages((prev) => [
            ...prev,
            {
              ...newMsg,
              sender: { _id: ownerId, username: 'You' },
            },
          ]);
        }
        return true;
      }
      return false;
    } catch (error) {
      console.error('Error sending message:', error);
      return false;
    } finally {
      if (mountedRef.current) setSending(false);
    }
  }, [ownerId, chatId, sending]);

  return {
    ownerId,
    messages,
    loading,
    sending,
    fetchMessages,
    sendMessage,
  } as const;
}
