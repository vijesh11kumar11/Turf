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
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../config/env';


interface Follower {
  _id: string;
  username: string;
  turfName: string;
  phone: string;
  verified: boolean;
}


interface Chat {
  _id: string;
  participant: {
    _id: string;
    username: string;
    turfName: string;
  };
  lastMessage?: {
    content: string;
    messageType: 'text' | 'shared_post';
    sharedPost?: {
      _id: string;
      mediaUrl: string;
      ownerId: {
        _id: string;
        username: string;
        profilePicture?: string;
        turf?: {
          logo?: string;
        };
      };
    };
    sender: string;
    timestamp: string;
  };
  updatedAt: string;
}


type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

interface ChatListScreenProps {
  // Remove navigation prop since we'll use useNavigation hook
}


const OwnerChatListScreen: React.FC<ChatListScreenProps> = () => {
  const navigation = useNavigation<NavigationProp>();
  const [followers, setFollowers] = useState<Follower[]>([]);
  const [chats, setChats] = useState<Chat[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'chats' | 'followers'>('followers');


  useEffect(() => {
    const getOwnerId = async () => {
      const id = await AsyncStorage.getItem('ownerId');
      console.log('Retrieved ownerId from AsyncStorage:', id);
      setOwnerId(id);
    };
    getOwnerId();
  }, []);


  const fetchChats = async () => {
    if (!ownerId) return;
   
    try {
      console.log('Fetching chats for ownerId:', ownerId);
      const response = await axios.get(`${API_BASE_URL}/chat/${ownerId}/chats`);
      console.log('Chats response:', response.data);
      console.log('First chat lastMessage:', response.data.chats?.[0]?.lastMessage);
      console.log('First chat sharedPost:', response.data.chats?.[0]?.lastMessage?.sharedPost);
      setChats(response.data.chats || []);
    } catch (error) {
      console.error('Error fetching chats:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };


  const fetchFollowers = async () => {
    if (!ownerId) return;
   
    try {
      console.log('Fetching followers for ownerId:', ownerId);
      console.log('API URL:', `${API_BASE_URL}/chat/${ownerId}/followers`);
     
      const response = await axios.get(`${API_BASE_URL}/chat/${ownerId}/followers`);
      console.log('Followers response:', response.data);
      console.log('Followers array:', response.data.followers);
     
      setFollowers(response.data.followers || []);
    } catch (error) {
      console.error('Error fetching followers:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };


  const startChat = async (targetId: string) => {
    if (!ownerId) return;
   
    try {
      const response = await axios.post(`${API_BASE_URL}/chat/${ownerId}/chat/${targetId}`);
      const chat = response.data.chat;
     
      navigation.navigate('ChatConversation', {
        chatId: chat._id,
        participantName: chat.participants.find((p: any) => p._id !== ownerId)?.username || 'User'
      });
    } catch (error) {
      console.error('Error starting chat:', error);
    }
  };


  const openExistingChat = (chat: Chat) => {
    navigation.navigate('ChatConversation', {
      chatId: chat._id,
      participantName: chat.participant.username
    });
  };


  const onRefresh = () => {
    setRefreshing(true);
    if (activeTab === 'chats') {
      fetchChats();
    } else {
      fetchFollowers();
    }
  };


  useEffect(() => {
    console.log('ChatListScreen - ownerId changed:', ownerId);
    console.log('ChatListScreen - activeTab:', activeTab);
   
    if (ownerId) {
      if (activeTab === 'chats') {
        console.log('Fetching chats...');
        fetchChats();
      } else {
        console.log('Fetching followers...');
        fetchFollowers();
      }
    }
  }, [ownerId, activeTab]);


  const renderChatItem = ({ item }: { item: Chat }) => {
    // Debug logging for shared posts (development only)
    if (__DEV__ && item.lastMessage?.messageType === 'shared_post') {
      console.log('=== FRONTEND SHARED POST DEBUG ===');
      console.log('Full lastMessage object:', JSON.stringify(item.lastMessage, null, 2));
      console.log('SharedPost object:', JSON.stringify(item.lastMessage.sharedPost, null, 2));
      console.log('OwnerId object:', JSON.stringify(item.lastMessage.sharedPost?.ownerId, null, 2));
      console.log('MediaUrl:', item.lastMessage.sharedPost?.mediaUrl);
      console.log('Profile Picture:', item.lastMessage.sharedPost?.ownerId?.profilePicture);
      console.log('Turf Logo:', item.lastMessage.sharedPost?.ownerId?.turf?.logo);
      console.log('====================================');
    }
   
    return (
      <TouchableOpacity
        style={styles.chatItem}
        onPress={() => openExistingChat(item)}
      >
        <View style={styles.chatInfo}>
          <Text style={styles.chatUsername}>{item.participant.username}</Text>
          <Text style={styles.chatTurfName}>{item.participant.turfName}</Text>
          {item.lastMessage && (
            <View style={styles.lastMessageContainer}>
              {item.lastMessage.messageType === 'shared_post' && item.lastMessage.sharedPost ? (
                <View style={styles.sharedPostPreview}>
                  <Image
                    source={{
                      uri: item.lastMessage.sharedPost.mediaUrl || 'https://via.placeholder.com/50/cccccc/ffffff?text=IMG'
                    }}
                    style={styles.sharedPostImage}
                    onError={() => {
                      if (__DEV__) {
                        console.log('Failed to load shared post image:', item.lastMessage?.sharedPost?.mediaUrl);
                      }
                    }}
                    onLoad={() => {
                      if (__DEV__) {
                        console.log('Successfully loaded shared post image');
                      }
                    }}
                  />
                  <View style={styles.sharedPostTextContainer}>
                    <View style={styles.sharedPostHeader}>
                      {/* Profile picture with better fallback handling */}
                      <View style={styles.profilePicContainer}>
                        {item.lastMessage.sharedPost.ownerId?.profilePicture || item.lastMessage.sharedPost.ownerId?.turf?.logo ? (
                          <Image
                            source={{
                              uri: item.lastMessage.sharedPost.ownerId?.profilePicture || item.lastMessage.sharedPost.ownerId?.turf?.logo
                            }}
                            style={styles.sharedPostProfilePic}
                            onError={(error) => {
                              if (__DEV__) {
                                console.log('Profile picture load error:', error);
                                console.log('Attempted URL:', item.lastMessage?.sharedPost?.ownerId?.profilePicture || item.lastMessage?.sharedPost?.ownerId?.turf?.logo);
                              }
                            }}
                            onLoad={() => {
                              if (__DEV__) {
                                console.log('Profile picture loaded successfully');
                              }
                            }}
                          />
                        ) : (
                          <View style={[styles.sharedPostProfilePic, styles.profilePlaceholder]}>
                            <Text style={styles.profilePlaceholderText}>
                              {item.lastMessage.sharedPost.ownerId?.username?.charAt(0)?.toUpperCase() || '?'}
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text style={[styles.lastMessage, styles.sharedPostMessage]} numberOfLines={1}>
                        📤 {item.lastMessage.sharedPost.ownerId?.username || 'Unknown'}'s post
                      </Text>
                    </View>
                  </View>
                </View>
              ) : (
                <Text style={styles.lastMessage} numberOfLines={1}>
                  {item.lastMessage.content}
                </Text>
              )}
            </View>
          )}
        </View>
        <View style={styles.chatMeta}>
          <Text style={styles.chatTime}>
            {new Date(item.updatedAt).toLocaleDateString()}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };


  const renderFollowerItem = ({ item }: { item: Follower }) => (
    <TouchableOpacity
      style={styles.followerItem}
      onPress={() => startChat(item._id)}
    >
      <View style={styles.followerInfo}>
        <Text style={styles.followerUsername}>
          {item.username} {item.verified && '✔️'}
        </Text>
        <Text style={styles.followerTurfName}>{item.turfName}</Text>
      </View>
      <TouchableOpacity
        style={styles.chatButton}
        onPress={() => startChat(item._id)}
      >
        <Text style={styles.chatButtonText}>💬</Text>
      </TouchableOpacity>
    </TouchableOpacity>
  );


  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }


  return (
    <View style={styles.container}>
      <TouchableOpacity 
        style={styles.backButton}
        onPress={() => navigation.goBack()}
      >
        <Text style={styles.backButtonText}>← Back</Text>
      </TouchableOpacity>
      
      <Text style={styles.title}>Messages</Text>
     
      {/* Tab Navigation */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'chats' && styles.activeTab]}
          onPress={() => setActiveTab('chats')}
        >
          <Text style={[styles.tabText, activeTab === 'chats' && styles.activeTabText]}>
            Chats
          </Text>
        </TouchableOpacity>
       
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'followers' && styles.activeTab]}
          onPress={() => setActiveTab('followers')}
        >
          <Text style={[styles.tabText, activeTab === 'followers' && styles.activeTabText]}>
            Followers
          </Text>
        </TouchableOpacity>
      </View>


      {/* Content */}
      {activeTab === 'chats' ? (
        <FlatList
          data={chats}
          keyExtractor={(item) => item._id}
          renderItem={renderChatItem}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>No chats yet</Text>
              <Text style={styles.emptySubtext}>Start a conversation with your followers</Text>
            </View>
          }
        />
      ) : (
        <FlatList
          data={followers}
          keyExtractor={(item) => item._id}
          renderItem={renderFollowerItem}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>No followers yet</Text>
              <Text style={styles.emptySubtext}>Get more followers to start chatting</Text>
            </View>
          }
        />
      )}
    </View>
  );
};


const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    paddingHorizontal: 16,
  },
  backButton: {
    backgroundColor: "#e3f2fd",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    marginTop: 16,
    marginBottom: 10,
    alignSelf: 'flex-start',
  },
  backButtonText: {
    color: "#1976d2",
    fontSize: 16,
    fontWeight: "600",
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginTop: 16,
    marginBottom: 20,
  },
  tabContainer: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    marginBottom: 16,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  activeTab: {
    borderBottomColor: '#007AFF',
  },
  tabText: {
    fontSize: 16,
    color: '#666',
  },
  activeTabText: {
    color: '#007AFF',
    fontWeight: 'bold',
  },
  chatItem: {
    flexDirection: 'row',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
    alignItems: 'center',
  },
  chatInfo: {
    flex: 1,
  },
  chatUsername: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  chatTurfName: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  lastMessage: {
    fontSize: 14,
    color: '#999',
  },
  lastMessageContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sharedPostPreview: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sharedPostImage: {
    width: 50,
    height: 50,
    borderRadius: 8,
    marginRight: 12,
    backgroundColor: '#f5f5f5',
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  sharedPostTextContainer: {
    flex: 1,
  },
  sharedPostHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  profilePicContainer: {
    marginRight: 4,
  },
  sharedPostProfilePic: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#f0f0f0',
    borderWidth: 1,
    borderColor: '#ddd',
  },
  profilePlaceholder: {
    backgroundColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  profilePlaceholderText: {
    color: 'white',
    fontSize: 10,
    fontWeight: 'bold',
  },
  sharedPostMessage: {
    fontStyle: 'italic',
    color: '#007AFF',
  },
  chatMeta: {
    alignItems: 'flex-end',
  },
  chatTime: {
    fontSize: 12,
    color: '#666',
  },
  followerItem: {
    flexDirection: 'row',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
    alignItems: 'center',
  },
  followerInfo: {
    flex: 1,
  },
  followerUsername: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  followerTurfName: {
    fontSize: 14,
    color: '#666',
  },
  chatButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  chatButtonText: {
    color: '#fff',
    fontSize: 16,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 60,
  },
  emptyText: {
    fontSize: 18,
    color: '#666',
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#999',
  },
});


export default OwnerChatListScreen;




