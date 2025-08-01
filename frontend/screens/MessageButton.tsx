import React, { useState, useEffect } from 'react';
import { TouchableOpacity, Text, StyleSheet, Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../config/env';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

interface MessageButtonProps {
  targetUserId: string;
  targetUsername: string;
}

const MessageButton: React.FC<MessageButtonProps> = ({ targetUserId, targetUsername }) => {
  const navigation = useNavigation<NavigationProp>();
  const [canChat, setCanChat] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkIfCanChat();
  }, [targetUserId]);

  const checkIfCanChat = async () => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      const response = await axios.get(`${API_BASE_URL}/user/connection-status/${targetUserId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success) {
        // Users can chat if either is connected to the other
        const canMessage = response.data.isCurrentConnectedToTarget || response.data.isTargetConnectedToCurrent;
        setCanChat(canMessage);
      }
    } catch (error) {
      console.error('Error checking chat permissions:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleMessagePress = () => {
    if (canChat) {
      navigation.navigate('Chat', {
        userId: targetUserId,
        username: targetUsername,
      });
    } else {
      Alert.alert('Cannot Message', 'You need to be connected with this user to send messages.');
    }
  };

  if (loading || !canChat) {
    return null; // Don't show button if can't chat
  }

  return (
    <TouchableOpacity style={styles.messageButton} onPress={handleMessagePress}>
      <Text style={styles.messageButtonText}>💬 Message</Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  messageButton: {
    backgroundColor: '#28a745',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    marginLeft: 10,
  },
  messageButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
});

export default MessageButton;
