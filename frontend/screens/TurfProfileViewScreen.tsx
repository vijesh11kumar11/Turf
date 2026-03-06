import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  TextInput,
  Alert,
  ScrollView,
  Platform,
} from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import api from '../services/api';
import { useRoute, RouteProp, useFocusEffect, useNavigation } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../config/env';
import { appendFormFile } from '../utils/upload';
import { RootStackParamList } from '../types/navigation';

type TurfProfileRouteProp = RouteProp<RootStackParamList, 'TurfProfileView'>;

interface TurfProfileViewScreenProps {
  navigation: any;
}

const TurfProfileViewScreen: React.FC<TurfProfileViewScreenProps> = ({ navigation }) => {
  const route = useRoute<TurfProfileRouteProp>();

  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [editMode, setEditMode] = useState(false);
  const [newBio, setNewBio] = useState('');
  const [updating, setUpdating] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);
  
  // New state for tabs and posts/reels
  const [activeTab, setActiveTab] = useState<'posts' | 'reels'>('posts');
  const [posts, setPosts] = useState<any[]>([]);
  const [reels, setReels] = useState<any[]>([]);
  const [postsLoading, setPostsLoading] = useState(false);

  // Load ownerId from param or async storage
  useEffect(() => {
    const loadOwnerId = async () => {
      // Get current logged-in user's ID
      const storedCurrentUserId = await AsyncStorage.getItem('ownerId');
      const storedRole = await AsyncStorage.getItem('userRole');
      setCurrentUserId(storedCurrentUserId);
      setUserRole(storedRole);

      if (route.params?.ownerId) {
        // Viewing another owner's profile
        setOwnerId(route.params.ownerId);
      } else {
        // Viewing own profile
        if (storedCurrentUserId) setOwnerId(storedCurrentUserId);
      }
    };
    loadOwnerId();
  }, [route.params]);

  const fetchProfile = async () => {
    if (!ownerId) return;
    try {
      const res = await api.get(`/turf/${ownerId}/profile`);
      setProfile(res.data);
      setNewBio(res.data.bio || '');
    } catch (err) {
      console.error('Error fetching profile:', err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch posts from the backend
  const fetchPosts = async () => {
    if (!ownerId) return;
    try {
      setPostsLoading(true);
      const res = await api.get(`/turf/${ownerId}/posts`);
      
      if (res.data.success) {
        const allPosts = res.data.posts || [];
        const imagePosts = allPosts.filter((post: any) => post.mediaType === 'image');
        const videoPosts = allPosts.filter((post: any) => post.mediaType === 'video');
        
        setPosts(imagePosts);
        setReels(videoPosts);
      }
    } catch (err) {
      console.error('Error fetching posts:', err);
    } finally {
      setPostsLoading(false);
    }
  };

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets.length > 0) {
      const selected = result.assets[0];
      const uri = selected.uri;
      const fileName = 'logo.jpg';
      const formData = new FormData();
      await appendFormFile(formData, 'logo', uri, { name: fileName, type: 'image/jpeg' });

      try {
        setUpdating(true);
        await api.patch(`/turf/${ownerId}/update`, formData);
        fetchProfile();
      } catch (error) {
        Alert.alert('Upload failed', 'Error updating profile image.');
      } finally {
        setUpdating(false);
      }
    }
  };

  const updateBio = async () => {
    try {
      setUpdating(true);
  await api.patch(`/turf/${ownerId}/update`, { bio: newBio });
      fetchProfile();
      setEditMode(false);
    } catch (err) {
      Alert.alert('Update failed', 'Could not update bio.');
    } finally {
      setUpdating(false);
    }
  };

  const handlePostUpload = () => {
    navigation.navigate('PostUpload', { ownerId });
  };

  const handleFollow = async () => {
    if (!currentUserId || !ownerId) return;
    
    try {
      setFollowLoading(true);
      const endpoint = isFollowing ? 'unfollow' : 'follow';
      await api.post(`/follow/${ownerId}/${endpoint}`, {
        followerId: currentUserId
      });
      
      setIsFollowing(!isFollowing);
      // Refresh profile to update follower count
      fetchProfile();
    } catch (error) {
      console.error('Follow/Unfollow error:', error);
      Alert.alert('Error', 'Failed to update follow status');
    } finally {
      setFollowLoading(false);
    }
  };

  const startDirectChat = async () => {
    if (!currentUserId || !ownerId) return;
    
    try {
  const response = await api.post(`/chat/${currentUserId}/chat/${ownerId}`);
      const chat = response.data.chat;
      
      navigation.navigate('ChatConversation', {
        chatId: chat._id,
        participantName: profile.username || profile.turfName
      });
    } catch (error) {
      console.error('Error starting chat:', error);
      Alert.alert('Error', 'Failed to start chat');
    }
  };

  const checkFollowStatus = async () => {
    if (!currentUserId || !ownerId || currentUserId === ownerId) return;
    
    try {
      const response = await api.get(`/follow/${ownerId}/status`, {
        params: { followerId: currentUserId }
      });
      setIsFollowing(response.data.isFollowing);
    } catch (error) {
      console.error('Check follow status error:', error);
    }
  };

  const renderTabButtons = () => (
    <View style={styles.tabContainer}>
      <TouchableOpacity
        style={[styles.tabButton, activeTab === 'posts' && styles.activeTab]}
        onPress={() => setActiveTab('posts')}
      >
        <Text style={[styles.tabIcon, activeTab === 'posts' && styles.activeTabText]}>📷</Text>
        <Text style={[styles.tabText, activeTab === 'posts' && styles.activeTabText]}>Posts</Text>
      </TouchableOpacity>
      
      <TouchableOpacity
        style={[styles.tabButton, activeTab === 'reels' && styles.activeTab]}
        onPress={() => setActiveTab('reels')}
      >
        <Text style={[styles.tabIcon, activeTab === 'reels' && styles.activeTabText]}>🎥</Text>
        <Text style={[styles.tabText, activeTab === 'reels' && styles.activeTabText]}>Reels</Text>
      </TouchableOpacity>
    </View>
  );

  const renderPostItem = ({ item }: { item: any }) => (
    <TouchableOpacity
      style={styles.postItem}
      onPress={() => navigation.navigate('PostFeed', { postId: item._id, ownerId: ownerId })}
    >
      <Image source={{ uri: item.mediaUrl }} style={styles.gridImage} />
      <View style={styles.postOverlay}>
        <Text style={styles.likesText}>❤️ {item.likes?.length || 0}</Text>
      </View>
    </TouchableOpacity>
  );

 const renderReelItem = ({ item }: { item: any }) => (
  <TouchableOpacity
    style={styles.reelItem}
    onPress={() => navigation.navigate('PostFeed', { postId: item._id, ownerId: ownerId })}
  >
    <Video
      source={{ uri: item.mediaUrl }}  // This is the URL of the video
      style={styles.gridImage}  // You can customize the style as needed
      shouldPlay={false}  // Set this to true if you want the video to auto-play
      resizeMode={ResizeMode.COVER}  // Use the correct enum value
      isLooping={false}  // Set this to true if you want the video to loop
    />
    <View style={styles.reelOverlay}>
      <Text style={styles.playIcon}>▶️</Text>
      <Text style={styles.likesText}>❤️ {item.likes?.length || 0}</Text>
    </View>
  </TouchableOpacity>
)

  useEffect(() => {
    if (ownerId) {
      fetchProfile();
      fetchPosts();
      checkFollowStatus();
    }
  }, [ownerId, currentUserId]);

  useFocusEffect(
    React.useCallback(() => {
      if (ownerId) {
        fetchPosts();
      }
    }, [ownerId])
  );

  if (!ownerId) {
    return (
      <View style={styles.center}>
        <Text>Owner ID not provided.</Text>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={styles.center}>
        <Text>Failed to load profile.</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      {/* Back Button Header */}
      <View style={styles.backHeader}>
        <TouchableOpacity 
          style={styles.backButton} 
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backButtonText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Turf Profile</Text>
        <TouchableOpacity 
          style={styles.homeButton} 
          onPress={() => navigation.navigate('OwnerWelcome')}
        >
          <Text style={styles.homeButtonText}>🏠</Text>
        </TouchableOpacity>
      </View>
      
      <View style={styles.header}>
        <TouchableOpacity onPress={pickImage}>
          <Image
            source={
              profile.logo
                ? { uri: profile.logo }
                : require('../assets/default-logo.png')
            }
            style={styles.logo}
            onError={() => console.log('Failed to load profile image:', profile.logo)}
          />
        </TouchableOpacity>
        <Text style={styles.turfName}>
          {profile.turfName} {profile.isVerified && '✔️'}
        </Text>

        <View style={styles.statsRow}>
          <Text style={styles.statText}>Posts: {posts.length || 0}</Text>
          <Text style={styles.statText}>Reels: {reels.length || 0}</Text>
          <TouchableOpacity
            onPress={() => navigation.navigate('FollowersFollowing', {
              ownerId: ownerId,
              profileName: profile.turfName || profile.username,
              initialTab: 'followers'
            })}
          >
            <Text style={[styles.statText, styles.clickableStatText]}>
              Followers: {profile.followers}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('FollowersFollowing', {
              ownerId: ownerId,
              profileName: profile.turfName || profile.username,
              initialTab: 'following'
            })}
          >
            <Text style={[styles.statText, styles.clickableStatText]}>
              Following: {profile.following}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Show different buttons based on whether it's own profile or other's profile */}
        {currentUserId === ownerId ? (
          // Own profile - show edit, upload, and view followers buttons
          <View style={styles.buttonRow}>
            <TouchableOpacity style={styles.button} onPress={() => setEditMode(!editMode)}>
              <Text>{editMode ? 'Cancel' : 'Edit Profile'}</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.button} onPress={handlePostUpload}>
              <Text>Upload Post</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.button, styles.messageButton]}
              onPress={() => navigation.navigate('ChatList')}
            >
              <Text style={[styles.buttonText, styles.messageButtonText]}>
                💬 Messages
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          // Other's profile - show follow and message buttons
          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={[styles.button, isFollowing ? styles.followingButton : styles.followButton]}
              onPress={handleFollow}
              disabled={followLoading}
            >
              {followLoading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={[styles.buttonText, isFollowing ? styles.followingButtonText : styles.followButtonText]}>
                  {isFollowing ? 'Following' : 'Follow'}
                </Text>
              )}
            </TouchableOpacity>
            
            {/* Message button - only show if following */}
            {isFollowing && (
              <TouchableOpacity
                style={[styles.button, styles.messageButton]}
                onPress={startDirectChat}
              >
                <Text style={[styles.buttonText, styles.messageButtonText]}>
                  💬 Message
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Book Now — only for regular users viewing another owner's profile */}
        {userRole === 'user' && currentUserId !== ownerId && ownerId && (
          <TouchableOpacity
            style={styles.bookNowBtn}
            onPress={() => navigation.navigate('BookSlots', { ownerId })}
            activeOpacity={0.85}
          >
            <Text style={styles.bookNowText}>🏟️  Book Now</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.bioSection}>
        <Text>📍 {profile.location}</Text>
        <Text>🕒 {profile.timings}</Text>
        <Text>🛠️ Facilities: {profile.facilities.join(', ')}</Text>

        {currentUserId === ownerId && editMode ? (
          <>
            <TextInput
              style={styles.input}
              value={newBio}
              onChangeText={setNewBio}
              multiline
              placeholder="Enter your bio"
            />
            <TouchableOpacity style={styles.button} onPress={updateBio} disabled={updating}>
              <Text>Save Bio</Text>
            </TouchableOpacity>
          </>
        ) : (
          <Text style={{ marginTop: 8 }}>📝 {profile.bio || 'No bio available.'}</Text>
        )}
      </View>

      {/* Tab Navigation */}
      {renderTabButtons()}

      {/* Content based on active tab */}
      <View style={styles.contentContainer}>
        {postsLoading ? (
          <ActivityIndicator size="large" color="#007AFF" style={styles.loader} />
        ) : (
          <>
            {activeTab === 'posts' ? (
              <FlatList
                data={posts}
                numColumns={3}
                keyExtractor={(item, index) => `post-${item._id || index}`}
                renderItem={renderPostItem}
                scrollEnabled={false}
                ListEmptyComponent={<Text style={styles.emptyText}>No posts yet</Text>}
              />
            ) : (
              <FlatList
              data={reels}
  numColumns={3}  // Set number of columns to 3 for displaying in one row
  keyExtractor={(item, index) => `reel-${item._id || index}`}
  renderItem={renderReelItem}
  scrollEnabled={false}
  ListEmptyComponent={<Text style={styles.emptyText}>No reels yet</Text>}
/>
            )}
          </>
        )}
      </View>
    </ScrollView>
  );
};

export default TurfProfileViewScreen;
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  backHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 12,
    backgroundColor: '#f8f9fa',
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
  },
  backButton: {
    padding: 8,
  },
  backButtonText: {
    fontSize: 16,
    color: '#007AFF',
    fontWeight: '500',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  homeButton: {
    padding: 8,
  },
  homeButtonText: {
    fontSize: 20,
    color: '#007AFF',
  },
  header: { alignItems: 'center', padding: 20 },
  logo: {
    width: 100,
    height: 100,
    borderRadius: 50,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#ccc',
  },
  turfName: { fontSize: 22, fontWeight: 'bold' },
  statsRow: {
    flexDirection: 'row',
    marginTop: 10,
    justifyContent: 'center',
    gap: 15,
    flexWrap: 'wrap',
  },
  statText: { fontSize: 14 },
  clickableStatText: {
    color: '#007AFF',
    textDecorationLine: 'underline',
  },
  button: {
    backgroundColor: '#eee',
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 6,
    marginTop: 10,
  },
  buttonText: {
    textAlign: 'center',
    fontWeight: '500',
  },
  followButton: {
    backgroundColor: '#007AFF',
  },
  followingButton: {
    backgroundColor: '#ccc',
  },
  followButtonText: {
    color: '#fff',
  },
  followingButtonText: {
    color: '#666',
  },
  messageButton: {
    backgroundColor: '#25D366',
  },
  messageButtonText: {
    color: '#fff',
  },
  bookNowBtn: {
    marginTop: 16,
    backgroundColor: '#e65100',
    paddingVertical: 14,
    paddingHorizontal: 40,
    borderRadius: 30,
    shadowColor: '#e65100',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
    alignSelf: 'stretch',
    marginHorizontal: 20,
  },
  bookNowText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  bioSection: {
    paddingHorizontal: 20,
    marginBottom: 15,
  },
  input: {
    borderColor: '#ccc',
    borderWidth: 1,
    padding: 8,
    marginTop: 10,
    borderRadius: 5,
  },
  
  // Tab styles
  tabContainer: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    marginHorizontal: 20,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 15,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  activeTab: {
    borderBottomColor: '#007AFF',
  },
  tabIcon: {
    fontSize: 20,
    marginBottom: 5,
  },
  tabText: {
    fontSize: 12,
    color: '#666',
  },
  activeTabText: {
    color: '#007AFF',
    fontWeight: 'bold',
  },
  
  // Content styles
  contentContainer: {
    flex: 1,
    paddingHorizontal: 20,
  },
  loader: {
    marginTop: 50,
  },
  emptyText: {
    textAlign: 'center',
    color: '#666',
    marginTop: 50,
    fontSize: 16,
  },
  
  // Grid item styles
  gridImage: {
    width: '93%',
    aspectRatio: 1,
    borderWidth: 1,
    borderColor: '#eee',
  },
  postItem: {
    position: 'relative',
    width: '33%',
  },
  reelItem: {
   position: 'relative',
  width: '33%',  // Ensures three items per row (100% / 3)
  marginBottom: 10,  // Add some spacing between the rows
  },
  postOverlay: {
    position: 'absolute',
    bottom: 5,
    right: 5,
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  reelOverlay: {
    position: 'absolute',
    bottom: 5,
    right: 5,
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
    alignItems: 'center',
  },
  likesText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
  playIcon: {
    color: 'white',
    fontSize: 16,
    marginBottom: 2,
  },

  // Full Width Image with marginTop and marginBottom
  fullWidthImage: {
    width: '100%',
    height: 200,
    resizeMode: 'cover',
    marginVertical: 20,  // Added marginTop and marginBottom
  },
});
