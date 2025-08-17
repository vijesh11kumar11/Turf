import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert } from 'react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../config/env';

const NotificationFeed = () => {
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Fetch notifications for the logged-in user
  const fetchNotifications = async () => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      const res = await axios.get(`${API_BASE_URL}/user/notifications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setNotifications(res.data.notifications);
    } catch (err) {
      console.error('Error loading notifications:', err);
    } finally {
      setLoading(false);
    }
  };

  // Mark a notification as read
  const markAsRead = async (notificationId: string) => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      await axios.patch(`${API_BASE_URL}/user/notifications/${notificationId}/read`, null, {
        headers: { Authorization: `Bearer ${token}` },
      });

      // Update state to mark the notification as read
      setNotifications((prevNotifications) =>
        prevNotifications.map((notif) =>
          notif._id === notificationId ? { ...notif, read: true } : notif
        )
      );
    } catch (err) {
      Alert.alert('Error', 'Could not mark notification as read');
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  const respondInvite = async (inviteRef: any, action: 'accept' | 'decline', notificationId: string) => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      const inviteId = typeof inviteRef === 'string' ? inviteRef : inviteRef?._id;
      if (!inviteId) throw new Error('Invalid invite id');
      await axios.post(`${API_BASE_URL}/community/invites/${inviteId}/respond`, { action }, {
        headers: { Authorization: `Bearer ${token}` },
      });
      // Mark notification as read and optionally update message
      setNotifications(prev => prev.map(n => n._id === notificationId ? { 
        ...n, 
        read: true, 
        message: action === 'accept' ? '✅ Joined community' : '❌ Invite declined',
        invite: typeof n.invite === 'object' ? { ...n.invite, status: action === 'accept' ? 'accepted' : 'declined' } : n.invite
      } : n));
    } catch (e:any) {
      Alert.alert('Error', e.response?.data?.error || 'Failed to respond');
    }
  };

  const renderNotification = ({ item }: any) => {
    const inviteObj = typeof item.invite === 'object' ? item.invite : null;
    const isInvite = item.type === 'community_invite' && item.invite && (!inviteObj || inviteObj.status === 'pending');
    const isRole = item.type === 'community_role';
    return (
      <View style={[styles.notificationContainer, item.read && styles.readNotification, isRole && styles.roleNotification]}>
        <TouchableOpacity onPress={() => markAsRead(item._id)}>
          <Text style={[styles.message, isRole && styles.roleMessage]}>
            {item.message}
          </Text>
          <Text style={styles.timestamp}>{new Date(item.createdAt).toLocaleString()}</Text>
        </TouchableOpacity>
        {isInvite && (
          <View style={styles.actionsRow}>
            <TouchableOpacity style={[styles.actionBtn, styles.acceptBtn]} onPress={() => respondInvite(item.invite, 'accept', item._id)}>
              <Text style={styles.actionText}>Accept</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.actionBtn, styles.declineBtn]} onPress={() => respondInvite(item.invite, 'decline', item._id)}>
              <Text style={styles.actionText}>Decline</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  return loading ? (
    <Text>Loading...</Text>
  ) : (
    <FlatList
      data={notifications}
      keyExtractor={(item) => item._id}
      renderItem={renderNotification}
      contentContainerStyle={styles.container}
    />
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 10,
  },
  notificationContainer: {
    backgroundColor: '#f8f9fa',
    padding: 10,
    marginBottom: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  actionsRow: {
    flexDirection: 'row',
    marginTop: 8,
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 6,
    alignItems: 'center',
  },
  acceptBtn: {
    backgroundColor: '#2e7d32',
  },
  declineBtn: {
    backgroundColor: '#c62828',
  },
  actionText: {
    color: '#fff',
    fontWeight: '600',
  },
  readNotification: {
    backgroundColor: '#e9ecef',
  },
  roleNotification: {
    borderColor: '#4a90e2',
    backgroundColor: '#eef6ff'
  },
  message: {
    fontSize: 14,
    fontWeight: '500',
    color: '#333',
  },
  roleMessage: {
    color: '#0d47a1'
  },
  timestamp: {
    fontSize: 12,
    color: '#888',
    marginTop: 5,
  },
});

export default NotificationFeed;
