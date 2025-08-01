import React, { useState, useEffect } from 'react';
import { Modal, View, Text, TouchableOpacity, FlatList, Alert, StyleSheet, Image } from 'react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../config/env';

interface ConnectedUser {
  userId: string;
  username: string;
  profilePhoto?: string;
}

interface SharePostModalProps {
  postId: string;
  isVisible: boolean;
  onClose: () => void;
}

const SharePostModal: React.FC<SharePostModalProps> = ({ postId, isVisible, onClose }) => {
  const [connectedUsers, setConnectedUsers] = useState<ConnectedUser[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchConnectedUsers = async () => {
      const token = await AsyncStorage.getItem('authToken');
      try {
        setLoading(true);
        const res = await axios.get(`${API_BASE_URL}/user/connected-users`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setConnectedUsers(res.data.users);
      } catch (err) {
        Alert.alert('Error', 'Failed to load connected users');
      } finally {
        setLoading(false);
      }
    };

    if (isVisible) {
      fetchConnectedUsers();
    }
  }, [isVisible]);

  const handleSharePost = async (receiverId: string) => {
    const token = await AsyncStorage.getItem('authToken');
    try {
      await axios.post(
        `${API_BASE_URL}/user/messages/share-post`,
        { receiverId, postId },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      Alert.alert('Success', 'Post shared successfully');
      onClose(); // Close the modal
    } catch (err) {
      Alert.alert('Error', 'Failed to share post');
    }
  };

  const renderUser = ({ item }: { item: ConnectedUser }) => (
    <TouchableOpacity style={styles.userItem} onPress={() => handleSharePost(item.userId)}>
      <Image
        source={{ uri: item.profilePhoto || 'https://via.placeholder.com/50' }}
        style={styles.profilePhoto}
      />
      <View style={styles.userInfo}>
        <Text style={styles.username}>{item.username}</Text>
        <Text style={styles.userId}>@{item.userId}</Text>
      </View>
      <TouchableOpacity style={styles.sendButton} onPress={() => handleSharePost(item.userId)}>
        <Text style={styles.sendButtonText}>Send</Text>
      </TouchableOpacity>
    </TouchableOpacity>
  );

  return (
    <Modal visible={isVisible} onRequestClose={onClose} animationType="slide">
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Share Post</Text>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeButtonText}>✕</Text>
          </TouchableOpacity>
        </View>
        
        {loading ? (
          <View style={styles.loadingContainer}>
            <Text style={styles.loadingText}>Loading connected users...</Text>
          </View>
        ) : connectedUsers.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>No connected users found</Text>
            <Text style={styles.emptySubtext}>Connect with users to share posts with them</Text>
          </View>
        ) : (
          <FlatList
            data={connectedUsers}
            renderItem={renderUser}
            keyExtractor={(item) => item.userId}
            style={styles.usersList}
            showsVerticalScrollIndicator={false}
          />
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    paddingTop: 50, // Account for status bar
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  closeButton: {
    padding: 5,
  },
  closeButtonText: {
    fontSize: 20,
    color: '#666',
  },
  usersList: {
    flex: 1,
    paddingHorizontal: 20,
  },
  userItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  profilePhoto: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginRight: 15,
  },
  userInfo: {
    flex: 1,
  },
  username: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 2,
  },
  userId: {
    fontSize: 14,
    color: '#666',
  },
  sendButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
  },
  sendButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 16,
    color: '#666',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtext: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
  },
});

export default SharePostModal;
