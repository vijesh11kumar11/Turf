import React, { useState, useEffect } from 'react';
import { Button, Alert, View, Text, Modal, TouchableOpacity, StyleSheet } from 'react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../config/env';

interface ConnectButtonProps {
  targetUserId: string;  // The user we want to connect with
  onConnectionChange?: () => void; // Callback when connection status changes
}

const ConnectButton: React.FC<ConnectButtonProps> = ({ targetUserId, onConnectionChange }) => {
  const [connectionStatus, setConnectionStatus] = useState('not_connected'); // 'not_connected', 'connected', 'turfmate'
  const [targetUsername, setTargetUsername] = useState('');
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirmationType, setConfirmationType] = useState<'connected' | 'turfmate' | null>(null);

  // Fetch connection status
  useEffect(() => {
    const fetchConnectionStatus = async () => {
      const token = await AsyncStorage.getItem('authToken');
      try {
        // Get connection status
        const statusRes = await axios.get(`${API_BASE_URL}/user/connection-status/${targetUserId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        // Get target user's profile for username
        const profileRes = await axios.get(`${API_BASE_URL}/user/profile/${targetUserId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        setConnectionStatus(statusRes.data.status);
        setTargetUsername(profileRes.data.user.username);
      } catch (err) {
        console.error('Error fetching connection status:', err);
      }
    };

    fetchConnectionStatus();
  }, [targetUserId]);

  // Handle Connect button click
  const handleConnect = async () => {
    const token = await AsyncStorage.getItem('authToken');

    console.log('Button clicked, current status:', connectionStatus);
    console.log('Target username:', targetUsername);

    // Show confirmation modal for disconnect
    if (connectionStatus === 'connected') {
      console.log('Showing disconnect confirmation for connected user');
      setConfirmationType('connected');
      setShowConfirmModal(true);
    } else if (connectionStatus === 'turfmate') {
      console.log('Showing disconnect confirmation for turfmate');
      setConfirmationType('turfmate');
      setShowConfirmModal(true);
    } else {
      // Direct connect for not_connected status
      console.log('Direct connect for not_connected status');
      performConnect(token);
    }
  };

  const handleConfirmDisconnect = async () => {
    const token = await AsyncStorage.getItem('authToken');
    setShowConfirmModal(false);
    performConnect(token);
  };

  const handleCancelDisconnect = () => {
    setShowConfirmModal(false);
    setConfirmationType(null);
  };

  const performConnect = async (token: string | null) => {
    try {
      console.log('Performing connect action...');
      console.log('Current connectionStatus before action:', connectionStatus);
      
      const response = await axios.patch(
        `${API_BASE_URL}/user/connect`,
        { targetUserId },
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      console.log('Connect response:', response.data);

      if (response.data.success) {
        console.log('Connect action successful:', response.data.message);
        Alert.alert('Success', response.data.message);
        
        // Immediately refresh connection status
        console.log('Refreshing connection status...');
        const statusRes = await axios.get(`${API_BASE_URL}/user/connection-status/${targetUserId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        
        console.log('New status response:', statusRes.data);
        console.log('Setting new status to:', statusRes.data.status);
        
        setConnectionStatus(statusRes.data.status);
        
        // Call the callback to notify parent component about connection change
        if (onConnectionChange) {
          onConnectionChange();
        }
      } else {
        console.log('Connect action failed:', response.data);
        Alert.alert('Error', 'Something went wrong');
      }
    } catch (err) {
      console.error('Error in performConnect:', err);
      Alert.alert('Error', 'Failed to update connection');
    }
  };

  const getButtonTitle = () => {
    switch (connectionStatus) {
      case 'turfmate':
        return 'Turfmate';
      case 'connected':
        return 'Connected';
      default:
        return 'Connect';
    }
  };

  return (
    <>
      <Button
        title={getButtonTitle()}
        onPress={handleConnect}
      />
      
      {/* Custom Confirmation Modal */}
      <Modal
        visible={showConfirmModal}
        transparent={true}
        animationType="fade"
        onRequestClose={handleCancelDisconnect}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <Text style={styles.modalTitle}>
              {confirmationType === 'turfmate' ? 'Disconnect Turfmate' : 'Disconnect'}
            </Text>
            <Text style={styles.modalMessage}>
              {confirmationType === 'turfmate' 
                ? `Are you sure you want to disconnect from being turfmate with ${targetUsername}?`
                : `Are you sure you want to disconnect from ${targetUsername}?`
              }
            </Text>
            <View style={styles.modalButtons}>
              <TouchableOpacity 
                style={[styles.modalButton, styles.cancelButton]} 
                onPress={handleCancelDisconnect}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.modalButton, styles.disconnectButton]} 
                onPress={handleConfirmDisconnect}
              >
                <Text style={styles.disconnectButtonText}>Disconnect</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContainer: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 24,
    margin: 20,
    minWidth: 280,
    maxWidth: 400,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 8,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 12,
    textAlign: 'center',
  },
  modalMessage: {
    fontSize: 16,
    color: '#666',
    marginBottom: 24,
    textAlign: 'center',
    lineHeight: 22,
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: '#f0f0f0',
    borderWidth: 1,
    borderColor: '#ddd',
  },
  disconnectButton: {
    backgroundColor: '#ff4444',
  },
  cancelButtonText: {
    color: '#333',
    fontSize: 16,
    fontWeight: '600',
  },
  disconnectButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default ConnectButton;
