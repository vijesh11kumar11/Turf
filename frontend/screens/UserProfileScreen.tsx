import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  StatusBar,
  FlatList,
  Modal,
  ActivityIndicator,
} from 'react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../config/env';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';
import PostDetailModal from './PostDetailModal';
import ConnectButton from './ConnectButton';
import MessageButton from './MessageButton';
import { Alert } from 'react-native';

const { width, height } = Dimensions.get('window');
const isTablet = width > 768;
const isDesktop = width > 1024;
const ITEM_SIZE = isDesktop ? (width - 120) / 4 : isTablet ? (width - 80) / 3 : (width - 60) / 3;

type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'UserProfile'>;

interface Post {
  _id: string;
  imageUrl: string;
  caption: string;
  likesCount?: number;
  createdAt: string;
  username?: string;
}

interface UserData {
  userId: string;
  username: string;
  bio: string;
  profilePhoto: string;
}

const UserProfileScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute();
  const { userId, username: routeUsername } = route.params as { userId: string; username: string };

  const [userData, setUserData] = useState<UserData | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedPostIndex, setSelectedPostIndex] = useState(0);
  const [profileImageModalVisible, setProfileImageModalVisible] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [connectionKey, setConnectionKey] = useState(0); // Key to force re-render of connection components
  const [myCommunity, setMyCommunity] = useState<any>(null);
  const [isInviting, setIsInviting] = useState(false);
  const [invitePending, setInvitePending] = useState(false);
  const [isMemberSameCommunity, setIsMemberSameCommunity] = useState(false);

  // Connection states for the viewed user
  const [myConnections, setMyConnections] = useState<any[]>([])
  const [connectors, setConnectors] = useState<any[]>([])
  const [turfmates, setTurfmates] = useState<any[]>([])
  const [connectionsModalVisible, setConnectionsModalVisible] = useState(false)
  const [connectionsModalType, setConnectionsModalType] = useState<'myConnections' | 'connectors' | 'turfmates'>('myConnections')

  useEffect(() => {
    fetchCurrentUser();
    fetchUserProfile();
    fetchUserPosts();
    fetchConnectionsData();
  fetchMyCommunity();
  checkInviteStatus();
  }, [userId]);

  const fetchCurrentUser = async () => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      const response = await axios.get(`${API_BASE_URL}/user/profile`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success && response.data.user.userId) {
        // Get the current user's userId from the API response
        setCurrentUserId(response.data.user.userId);
        console.log('Current user ID set to:', response.data.user.userId);
      }
    } catch (error) {
      console.error('Error fetching current user:', error);
    }
  };

  // Function to refresh connection status for both ConnectButton and MessageButton
  const handleConnectionChange = () => {
    console.log('Connection status changed, refreshing components...');
    setConnectionKey(prev => prev + 1); // This will force re-render of components with this key
  };

  const fetchUserProfile = async () => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      const response = await axios.get(`${API_BASE_URL}/user/profile/${userId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success) {
        setUserData(response.data.user);
      }
    } catch (error) {
      console.error('Error fetching user profile:', error);
    }
  };

  const fetchUserPosts = async () => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      const response = await axios.get(`${API_BASE_URL}/user/post/user/${userId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.data.success) {
        const postsData = response.data.posts.map((post: any) => ({
          ...post,
          username: routeUsername,
          createdAt: post.createdAt || new Date().toISOString(),
        }));
        setPosts(postsData);
      }
    } catch (error) {
      console.error('Error fetching user posts:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchConnectionsData = async () => {
    try {
      const token = await AsyncStorage.getItem("authToken")
      if (!token || !userId) return

      console.log('Fetching connections for viewed user:', userId)

      // Use the new endpoint to get connections for the specific user
      const response = await axios.get(`${API_BASE_URL}/user/connections/${userId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })

      if (response.data.success) {
        const { myConnections, connectors, turfmates } = response.data

        console.log('Connection counts for viewed user:')
        console.log('- My Connections:', myConnections.length)
        console.log('- Connectors:', connectors.length)
        console.log('- Turfmates:', turfmates.length)

        setMyConnections(myConnections)
        setConnectors(connectors)
        setTurfmates(turfmates)
      }
    } catch (error) {
      console.error("Error fetching connections data:", error)
    }
  }

  const fetchMyCommunity = async () => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      if (!token) return;
      const res = await axios.get(`${API_BASE_URL}/community/mine`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.data.success) setMyCommunity(res.data.community);
    } catch (e) {
      console.log('Error fetching my community', e);
    }
  };

  const checkInviteStatus = async () => {
    try {
      if (!userData?.userId) return;
      const token = await AsyncStorage.getItem('authToken');
      if (!token || !myCommunity) return;
      const res = await axios.get(`${API_BASE_URL}/community/${myCommunity.communityId}/invite-status/${userData.userId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.data.success) {
        setInvitePending(res.data.pendingInvite);
        setIsMemberSameCommunity(res.data.isMember);
      }
    } catch (e) {
      // silent
    }
  };

  const canInvite = () => {
  if (!myCommunity || !currentUserId || !userData?.userId) return false;
    // Already same user
    if (currentUserId === userData.userId) return false;
    // Is target already in my community?
  const targetInCommunity = isMemberSameCommunity || myCommunity.members?.some((m: any) => m.user?.userId === userData.userId);
    if (targetInCommunity) return false;
    // Is current user head or subadmin?
    const meEntry = myCommunity.members?.find((m: any) => m.user?.userId === currentUserId);
    return meEntry && ['head','subadmin'].includes(meEntry.role);
  };

  const handleInvite = async () => {
    if (!myCommunity) return;
    try {
      setIsInviting(true);
      const token = await AsyncStorage.getItem('authToken');
      const res = await axios.post(`${API_BASE_URL}/community/${myCommunity.communityId}/invite`, { targetUserId: userData?.userId }, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setInvitePending(true);
      if (res.data.alreadyPending) {
        Alert.alert('Already Invited', 'An invite is already pending for this user.');
      } else {
        Alert.alert('Invite Sent', 'Community invitation sent successfully');
      }
    } catch (e:any) {
      Alert.alert('Error', e.response?.data?.error || 'Failed to send invite');
    } finally {
      setIsInviting(false);
    }
  };

  const handleGoBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    }
  };

  const handlePostPress = (index: number) => {
    setSelectedPostIndex(index);
    setModalVisible(true);
  };

  const renderPost = ({ item, index }: { item: Post; index: number }) => (
    <TouchableOpacity
      style={[styles.postItem, { width: ITEM_SIZE, height: ITEM_SIZE }]}
      onPress={() => handlePostPress(index)}
    >
      <Image source={{ uri: `${API_BASE_URL}${item.imageUrl}` }} style={styles.postImage} />
      <View style={styles.postOverlay}>
        <Text style={styles.likesText}>♥ {item.likesCount || 0}</Text>
      </View>
    </TouchableOpacity>
  );

  const containerStyle = isDesktop
    ? styles.desktopContainer
    : isTablet
      ? styles.tabletContainer
      : styles.mobileContainer;

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#3498db" />
      </View>
    );
  }

  return (
    <>
      <ScrollView style={styles.container} contentContainerStyle={containerStyle}>
        <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />

        {/* Header */}
        <View style={[styles.header, isDesktop && styles.desktopHeader]}>
          <TouchableOpacity onPress={handleGoBack} style={styles.backButton}>
            <Text style={styles.backButtonText}>← Back</Text>
          </TouchableOpacity>
          <Text style={[styles.headerTitle, isDesktop && styles.desktopHeaderTitle]}>
            {userData?.username || routeUsername}
          </Text>
          <View style={{ width: 60 }} />
        </View>

        {/* Profile Section */}
        <View style={[styles.profileSection, isDesktop && styles.desktopProfileSection]}>
          <TouchableOpacity
            onPress={() => setProfileImageModalVisible(true)}
            style={styles.profileImageContainer}
          >
            {userData?.profilePhoto ? (
              <Image
                source={{ uri: `${API_BASE_URL}${userData.profilePhoto}` }}
                style={styles.profileImage}
              />
            ) : (
              <View style={styles.defaultProfileImage}>
                <Text style={styles.defaultProfileText}>
                  {userData?.username?.[0]?.toUpperCase() || routeUsername?.[0]?.toUpperCase() || 'U'}
                </Text>
              </View>
            )}
          </TouchableOpacity>

          <View style={styles.profileInfo}>
            <View style={styles.statsContainer}>
              <View style={styles.statItem}>
                <Text style={[styles.statNumber, isDesktop && styles.desktopStatNumber]}>
                  {posts.length}
                </Text>
                <Text style={[styles.statLabel, isDesktop && styles.desktopStatLabel]}>Posts</Text>
              </View>
              <TouchableOpacity 
                style={styles.statItem}
                onPress={() => {
                  setConnectionsModalType('connectors')
                  setConnectionsModalVisible(true)
                }}
              >
                <Text style={[styles.statNumber, isDesktop && styles.desktopStatNumber]}>
                  {connectors.length}
                </Text>
                <Text style={[styles.statLabel, isDesktop && styles.desktopStatLabel]}>Connectors</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={styles.statItem}
                onPress={() => {
                  setConnectionsModalType('myConnections')
                  setConnectionsModalVisible(true)
                }}
              >
                <Text style={[styles.statNumber, isDesktop && styles.desktopStatNumber]}>
                  {myConnections.length}
                </Text>
                <Text style={[styles.statLabel, isDesktop && styles.desktopStatLabel]}>Connections</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={styles.statItem}
                onPress={() => {
                  setConnectionsModalType('turfmates')
                  setConnectionsModalVisible(true)
                }}
              >
                <Text style={[styles.statNumber, isDesktop && styles.desktopStatNumber]}>
                  {turfmates.length}
                </Text>
                <Text style={[styles.statLabel, isDesktop && styles.desktopStatLabel]}>Turfmates</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Bio Section */}
        <View style={[styles.bioSection, isDesktop && styles.desktopBioSection]}>
          <Text style={[styles.displayName, isDesktop && styles.desktopDisplayName]}>
            {userData?.username || routeUsername}
          </Text>
          <Text style={[styles.bioText, isDesktop && styles.desktopBioText]}>
            {userData?.bio || 'No bio available'}
          </Text>
        </View>

        {/* Connect and Message Buttons - Only show if viewing someone else's profile */}
        {userData?.userId && currentUserId && userData.userId !== currentUserId && (
          <View style={[styles.buttonContainer, isDesktop && styles.desktopButtonContainer]}>
            <ConnectButton 
              targetUserId={userData.userId} 
              onConnectionChange={handleConnectionChange}
              key={`connect-${connectionKey}`}
            />
            <MessageButton 
              targetUserId={userData.userId} 
              targetUsername={userData.username}
              key={`message-${connectionKey}`}
            />
            {canInvite() && !invitePending && (
              <TouchableOpacity style={styles.inviteButton} onPress={handleInvite} disabled={isInviting}>
                <Text style={styles.inviteButtonText}>{isInviting ? 'Inviting...' : 'Invite to Arena'}</Text>
              </TouchableOpacity>
            )}
            {invitePending && (
              <View style={[styles.inviteButton, { backgroundColor: '#888' }]}> 
                <Text style={styles.inviteButtonText}>Invited</Text>
              </View>
            )}
          </View>
        )}

        {/* Posts Grid */}
        <View style={styles.postsContainer}>
          {posts.length > 0 ? (
            <FlatList
              data={posts}
              renderItem={renderPost}
              keyExtractor={(item) => item._id}
              numColumns={isDesktop ? 4 : isTablet ? 3 : 3}
              scrollEnabled={false}
              contentContainerStyle={styles.postsGrid}
            />
          ) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>📷</Text>
              <Text style={[styles.emptyTitle, isDesktop && styles.desktopEmptyTitle]}>No Posts Yet</Text>
              <Text style={[styles.emptySubtitle, isDesktop && styles.desktopEmptySubtitle]}>
                This user hasn't shared any posts yet.
              </Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Post Detail Modal */}
      <PostDetailModal
        visible={modalVisible}
        posts={posts}
        initialPostIndex={selectedPostIndex}
        onClose={() => setModalVisible(false)}
        onPostDeleted={() => {}} // Read-only, no delete
        onCaptionUpdated={() => {}} // Read-only, no edit
      />

      {/* Profile Image Modal */}
      <Modal
        visible={profileImageModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setProfileImageModalVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setProfileImageModalVisible(false)}
        >
          <View style={styles.profileImageModalContainer}>
            {userData?.profilePhoto ? (
              <Image
                source={{ uri: `${API_BASE_URL}${userData.profilePhoto}` }}
                style={styles.modalProfileImage}
              />
            ) : (
              <View style={styles.modalDefaultProfileImage}>
                <Text style={styles.modalDefaultProfileText}>
                  {userData?.username?.[0]?.toUpperCase() || routeUsername?.[0]?.toUpperCase() || 'U'}
                </Text>
              </View>
            )}
            <Text style={styles.modalUsername}>{userData?.username || routeUsername}</Text>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Connections Modal */}
      <Modal
        visible={connectionsModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setConnectionsModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.connectionsModalContainer}>
            <View style={styles.connectionsModalHeader}>
              <TouchableOpacity onPress={() => setConnectionsModalVisible(false)}>
                <Text style={styles.connectionsModalClose}>✕</Text>
              </TouchableOpacity>
              <Text style={styles.connectionsModalTitle}>
                {connectionsModalType === 'myConnections' && `${userData?.username || routeUsername}'s Connections`}
                {connectionsModalType === 'connectors' && `${userData?.username || routeUsername}'s Connectors`}
                {connectionsModalType === 'turfmates' && `${userData?.username || routeUsername}'s Turfmates`}
              </Text>
              <View style={{ width: 24 }} />
            </View>
            
            <FlatList
              data={
                connectionsModalType === 'myConnections' ? myConnections :
                connectionsModalType === 'connectors' ? connectors : turfmates
              }
              keyExtractor={(item) => item.userId}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.connectionItem}
                  onPress={() => {
                    setConnectionsModalVisible(false)
                    navigation.navigate('UserProfile', { 
                      userId: item.userId, 
                      username: item.username 
                    })
                  }}
                >
                  <Image
                    source={
                      item.profilePhoto 
                        ? { uri: `${API_BASE_URL}${item.profilePhoto}` }
                        : require('../assets/default-logo.png')
                    }
                    style={styles.connectionProfilePhoto}
                  />
                  <Text style={styles.connectionUsername}>{item.username}</Text>
                </TouchableOpacity>
              )}
              showsVerticalScrollIndicator={false}
            />
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#ffffff',
  },
  mobileContainer: {
    padding: 16,
    paddingTop: 50,
  },
  tabletContainer: {
    padding: 24,
    alignItems: 'center',
  },
  desktopContainer: {
    padding: 40,
    alignItems: 'center',
    maxWidth: 1000,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eeeeee',
    marginBottom: 24,
  },
  desktopHeader: {
    marginBottom: 32,
  },
  backButton: {
    padding: 8,
  },
  backButtonText: {
    fontSize: 16,
    color: '#3498db',
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#262626',
    textAlign: 'center',
  },
  desktopHeaderTitle: {
    fontSize: 24,
  },
  profileSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  desktopProfileSection: {
    marginBottom: 32,
  },
  profileImageContainer: {
    position: 'relative',
    marginRight: 24,
  },
  profileImage: {
    width: 86,
    height: 86,
    borderRadius: 43,
    borderWidth: 2,
    borderColor: '#3498db',
  },
  defaultProfileImage: {
    width: 86,
    height: 86,
    borderRadius: 43,
    backgroundColor: '#3498db',
    justifyContent: 'center',
    alignItems: 'center',
  },
  defaultProfileText: {
    fontSize: 32,
    color: '#ffffff',
    fontWeight: 'bold',
  },
  profileInfo: {
    flex: 1,
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  statItem: {
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#262626',
  },
  desktopStatNumber: {
    fontSize: 20,
  },
  statLabel: {
    fontSize: 14,
    color: '#8e8e8e',
    marginTop: 4,
  },
  desktopStatLabel: {
    fontSize: 16,
  },
  bioSection: {
    marginBottom: 24,
  },
  desktopBioSection: {
    marginBottom: 32,
    width: '100%',
  },
  buttonContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
    paddingHorizontal: 20,
  },
  desktopButtonContainer: {
    marginBottom: 32,
    width: '100%',
    alignItems: 'center',
  },
  displayName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#262626',
    marginBottom: 8,
  },
  desktopDisplayName: {
    fontSize: 18,
  },
  bioText: {
    fontSize: 14,
    color: '#262626',
    lineHeight: 20,
  },
  desktopBioText: {
    fontSize: 16,
  },
  postsContainer: {
    flex: 1,
  },
  postsGrid: {
    gap: 2,
  },
  postItem: {
    position: 'relative',
    margin: 1,
  },
  postImage: {
    width: '100%',
    height: '100%',
    borderRadius: 4,
  },
  postOverlay: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  likesText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#262626',
    marginBottom: 8,
  },
  desktopEmptyTitle: {
    fontSize: 24,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#8e8e8e',
    textAlign: 'center',
  },
  desktopEmptySubtitle: {
    fontSize: 16,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileImageModalContainer: {
    alignItems: 'center',
    padding: 20,
  },
  modalProfileImage: {
    width: 300,
    height: 300,
    borderRadius: 150,
    borderWidth: 3,
    borderColor: '#3498db',
  },
  modalDefaultProfileImage: {
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: '#3498db',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalDefaultProfileText: {
    fontSize: 120,
    color: '#ffffff',
    fontWeight: 'bold',
  },
  modalUsername: {
    color: 'white',
    fontSize: 24,
    fontWeight: 'bold',
    marginTop: 20,
  },
  connectionsModalContainer: {
    backgroundColor: 'white',
    borderRadius: 20,
    marginHorizontal: 20,
    marginVertical: 100,
    maxHeight: '80%',
    overflow: 'hidden',
  },
  connectionsModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eeeeee',
  },
  connectionsModalClose: {
    fontSize: 24,
    color: '#8e8e8e',
    fontWeight: 'bold',
    width: 24,
    textAlign: 'center',
  },
  connectionsModalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#262626',
    textAlign: 'center',
    flex: 1,
  },
  connectionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f5f5f5',
  },
  connectionProfilePhoto: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
  },
  connectionUsername: {
    fontSize: 16,
    fontWeight: '500',
    color: '#262626',
  },
  inviteButton: {
    backgroundColor: '#007AFF',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    marginLeft: 8,
  },
  inviteButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
});

export default UserProfileScreen;
