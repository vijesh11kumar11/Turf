import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Image,
  RefreshControl,
  SafeAreaView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRoute, RouteProp } from '@react-navigation/native';
import { API_BASE_URL } from '../config/env';
import { RootStackParamList } from '../types/navigation';


type FollowersFollowingRouteProp = RouteProp<RootStackParamList, 'FollowersFollowing'>;


interface User {
  _id: string;
  username: string;
  turfName?: string;
  profilePicture?: string;
  phone: string;
  verified: boolean;
}


interface FollowersFollowingScreenProps {
  navigation: any;
}


const FollowersFollowingScreen: React.FC<FollowersFollowingScreenProps> = ({ navigation }) => {
  const route = useRoute<FollowersFollowingRouteProp>();
  const { ownerId, profileName, initialTab } = route.params;
 
  const [followers, setFollowers] = useState<User[]>([]);
  const [following, setFollowing] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'followers' | 'following'>(initialTab || 'followers');


  useEffect(() => {
    const getCurrentUserId = async () => {
      const id = await AsyncStorage.getItem('ownerId');
      setCurrentUserId(id);
    };
    getCurrentUserId();
  }, []);


  useEffect(() => {
    if (ownerId) {
      fetchData();
    }
  }, [ownerId, activeTab]);


  const fetchData = async () => {
    try {
      setLoading(true);
     
      if (activeTab === 'followers') {
        await fetchFollowers();
      } else {
        await fetchFollowing();
      }
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };


  const fetchFollowers = async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/follow/${ownerId}/followers`);
      if (response.data.success) {
        setFollowers(response.data.followers || []);
      }
    } catch (error) {
      console.error('Error fetching followers:', error);
      setFollowers([]);
    }
  };


  const fetchFollowing = async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/follow/${ownerId}/following`);
      if (response.data.success) {
        setFollowing(response.data.following || []);
      }
    } catch (error) {
      console.error('Error fetching following:', error);
      setFollowing([]);
    }
  };


  const handleFollow = async (targetUserId: string) => {
    if (!currentUserId) return;
   
    try {
      // Check if already following
      const isFollowing = following.some(user => user._id === targetUserId);
      const endpoint = isFollowing ? 'unfollow' : 'follow';
     
      await axios.post(`${API_BASE_URL}/follow/${targetUserId}/${endpoint}`, {
        followerId: currentUserId
      });
     
      // Refresh the data
      fetchData();
    } catch (error) {
      console.error('Follow/Unfollow error:', error);
    }
  };


  const startChat = async (targetUserId: string) => {
    if (!currentUserId) return;
   
    try {
      const response = await axios.post(`${API_BASE_URL}/chat/${currentUserId}/chat/${targetUserId}`);
      const chat = response.data.chat;
     
      const targetUser = [...followers, ...following].find(user => user._id === targetUserId);
     
      navigation.navigate('ChatConversation', {
        chatId: chat._id,
        participantName: targetUser?.username || 'User'
      });
    } catch (error) {
      console.error('Error starting chat:', error);
    }
  };


  const navigateToProfile = (userId: string) => {
    navigation.navigate('TurfProfileView', { ownerId: userId });
  };


  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };


  const renderUserItem = ({ item }: { item: User }) => {
    const isCurrentUser = item._id === currentUserId;
    const isFollowing = following.some(user => user._id === item._id);
   
    return (
      <TouchableOpacity
        style={styles.userItem}
        onPress={() => navigateToProfile(item._id)}
      >
        <Image
          source={{
            uri: item.profilePicture || 'https://via.placeholder.com/50/cccccc/ffffff?text=' + (item.username?.charAt(0) || '?')
          }}
          style={styles.userAvatar}
          onError={() => console.log('Failed to load avatar:', item.profilePicture)}
        />
       
        <View style={styles.userInfo}>
          <View style={styles.userNameRow}>
            <Text style={styles.userName}>
              {item.username}
              {item.verified && <Text style={styles.verifiedIcon}> ✓</Text>}
            </Text>
          </View>
          {item.turfName && (
            <Text style={styles.userTurfName}>{item.turfName}</Text>
          )}
        </View>
       
        <View style={styles.actionButtons}>
          {!isCurrentUser && (
            <>
              <TouchableOpacity
                style={[
                  styles.followButton,
                  isFollowing && styles.followingButton
                ]}
                onPress={() => handleFollow(item._id)}
              >
                <Text style={[
                  styles.followButtonText,
                  isFollowing && styles.followingButtonText
                ]}>
                  {isFollowing ? 'Following' : 'Follow'}
                </Text>
              </TouchableOpacity>
             
              <TouchableOpacity
                style={styles.messageButton}
                onPress={() => startChat(item._id)}
              >
                <Ionicons name="chatbubble-outline" size={20} color="#007AFF" />
              </TouchableOpacity>
            </>
          )}
        </View>
      </TouchableOpacity>
    );
  };


  const currentData = activeTab === 'followers' ? followers : following;
  const emptyMessage = activeTab === 'followers' ? 'No followers yet' : 'Not following anyone yet';


  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
       
        <View style={styles.headerCenter}>
          <Text style={styles.profileName}>{profileName}</Text>
        </View>
       
        <TouchableOpacity
          style={styles.homeButton}
          onPress={() => navigation.navigate('OwnerWelcome')}
        >
          <Text style={styles.homeButtonText}>🏠</Text>
        </TouchableOpacity>
      </View>


      {/* Tab Navigation */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'followers' && styles.activeTab]}
          onPress={() => setActiveTab('followers')}
        >
          <Text style={[styles.tabText, activeTab === 'followers' && styles.activeTabText]}>
            Followers
          </Text>
          <Text style={[styles.tabCount, activeTab === 'followers' && styles.activeTabCount]}>
            {followers.length}
          </Text>
        </TouchableOpacity>
       
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'following' && styles.activeTab]}
          onPress={() => setActiveTab('following')}
        >
          <Text style={[styles.tabText, activeTab === 'following' && styles.activeTabText]}>
            Following
          </Text>
          <Text style={[styles.tabCount, activeTab === 'following' && styles.activeTabCount]}>
            {following.length}
          </Text>
        </TouchableOpacity>
      </View>


      {/* Content */}
      {loading && !refreshing ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#007AFF" />
        </View>
      ) : (
        <FlatList
          data={currentData}
          keyExtractor={(item) => item._id}
          renderItem={renderUserItem}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Ionicons
                name={activeTab === 'followers' ? 'people-outline' : 'person-add-outline'}
                size={64}
                color="#ccc"
              />
              <Text style={styles.emptyText}>{emptyMessage}</Text>
              <Text style={styles.emptySubtext}>
                {activeTab === 'followers'
                  ? 'When people follow this account, they\'ll appear here.'
                  : 'Accounts you follow will appear here.'
                }
              </Text>
            </View>
          }
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
};


const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  backButton: {
    padding: 8,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  homeButton: {
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeButtonText: {
    fontSize: 20,
    color: '#333',
  },
  profileName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  tabContainer: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 16,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  activeTab: {
    borderBottomColor: '#007AFF',
  },
  tabText: {
    fontSize: 16,
    color: '#666',
    fontWeight: '500',
  },
  activeTabText: {
    color: '#007AFF',
    fontWeight: 'bold',
  },
  tabCount: {
    fontSize: 14,
    color: '#999',
    marginTop: 2,
  },
  activeTabCount: {
    color: '#007AFF',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  userItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f5f5f5',
  },
  userAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginRight: 12,
    backgroundColor: '#f0f0f0',
  },
  userInfo: {
    flex: 1,
  },
  userNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  userName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  verifiedIcon: {
    color: '#4CAF50',
    fontSize: 16,
  },
  userTurfName: {
    fontSize: 14,
    color: '#666',
    marginTop: 2,
  },
  actionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  followButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 8,
  },
  followingButton: {
    backgroundColor: '#f0f0f0',
    borderWidth: 1,
    borderColor: '#ddd',
  },
  followButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
  },
  followingButtonText: {
    color: '#333',
  },
  messageButton: {
    padding: 8,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 100,
    paddingHorizontal: 32,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 20,
  },
});


export default FollowersFollowingScreen;




