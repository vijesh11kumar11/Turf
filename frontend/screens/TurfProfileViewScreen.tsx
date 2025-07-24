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
  } from 'react-native';
  import axios from 'axios';
  import { useRoute, RouteProp, useFocusEffect } from '@react-navigation/native';
  import * as ImagePicker from 'expo-image-picker';
  import AsyncStorage from '@react-native-async-storage/async-storage';
  import { API_BASE_URL } from '../config/env';
  import { RootStackParamList } from '../types/navigation';

  type TurfProfileRouteProp = RouteProp<RootStackParamList, 'TurfProfileView'>;

  interface TurfProfileViewScreenProps {
    navigation: any;
  }

  const TurfProfileViewScreen: React.FC<TurfProfileViewScreenProps> = ({ navigation }) => {
    const route = useRoute<TurfProfileRouteProp>();

    const [ownerId, setOwnerId] = useState<string | null>(null);
    const [profile, setProfile] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [editMode, setEditMode] = useState(false);
    const [newBio, setNewBio] = useState('');
    const [updating, setUpdating] = useState(false);
    
    // New state for tabs and posts/reels
    const [activeTab, setActiveTab] = useState<'posts' | 'reels'>('posts');
    const [posts, setPosts] = useState<any[]>([]);
    const [reels, setReels] = useState<any[]>([]);
    const [postsLoading, setPostsLoading] = useState(false);

    // Load ownerId from param or async storage
    useEffect(() => {
      const loadOwnerId = async () => {
        if (route.params?.ownerId) {
          setOwnerId(route.params.ownerId);
          await AsyncStorage.setItem('ownerId', route.params.ownerId);
        } else {
          const stored = await AsyncStorage.getItem('ownerId');
          if (stored) setOwnerId(stored);
        }
      };
      loadOwnerId();
    }, [route.params]);

    const fetchProfile = async () => {
      if (!ownerId) return;
      try {
        const res = await axios.get(`${API_BASE_URL}/turf/${ownerId}/profile`);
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
        const res = await axios.get(`${API_BASE_URL}/turf/${ownerId}/posts`);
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
        const response = await fetch(uri);
        const blob = await response.blob();

        const formData = new FormData();
        formData.append('logo', blob, 'logo.jpg');

        try {
          setUpdating(true);
          await axios.patch(`${API_BASE_URL}/turf/${ownerId}/update`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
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
        await axios.patch(`${API_BASE_URL}/turf/${ownerId}/update`, { bio: newBio });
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
      <TouchableOpacity style={styles.postItem}>
        <Image source={{ uri: item.mediaUrl }} style={styles.gridImage} />
        <View style={styles.postOverlay}>
          <Text style={styles.likesText}>❤️ {item.likesCount || 0}</Text>
        </View>
      </TouchableOpacity>
    );

    const renderReelItem = ({ item }: { item: any }) => (
      <TouchableOpacity style={styles.reelItem}>
        <Image source={{ uri: item.mediaUrl }} style={styles.gridImage} />
        <View style={styles.reelOverlay}>
          <Text style={styles.playIcon}>▶️</Text>
          <Text style={styles.likesText}>❤️ {item.likesCount || 0}</Text>
        </View>
      </TouchableOpacity>
    );

    useEffect(() => {
      if (ownerId) {
        fetchProfile();
        fetchPosts();
      }
    }, [ownerId]);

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
        <View style={styles.header}>
          <TouchableOpacity onPress={pickImage}>
            <Image
              source={
                profile.logo
                  ? { uri: profile.logo }
                  : require('../assets/default-logo.png')
              }
              style={styles.logo}
            />
          </TouchableOpacity>
          <Text style={styles.turfName}>
            {profile.turfName} {profile.isVerified && '✔️'}
          </Text>

          <View style={styles.statsRow}>
            <Text style={styles.statText}>Posts: {posts.length || 0}</Text>
            <Text style={styles.statText}>Reels: {reels.length || 0}</Text>
            <Text style={styles.statText}>Followers: {profile.followers}</Text>
            <Text style={styles.statText}>Following: {profile.following}</Text>
          </View>

          {profile.isOwnProfile && (
            <View style={styles.buttonRow}>
              <TouchableOpacity style={styles.button} onPress={() => setEditMode(!editMode)}>
                <Text>{editMode ? 'Cancel' : 'Edit Profile'}</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.button} onPress={handlePostUpload}>
                <Text>Upload Post</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        <View style={styles.bioSection}>
          <Text>📍 {profile.location}</Text>
          <Text>🕒 {profile.timings}</Text>
          <Text>🛠️ Facilities: {profile.facilities.join(', ')}</Text>

          {editMode ? (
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
                  ListEmptyComponent={
                    <Text style={styles.emptyText}>No posts yet</Text>
                  }
                />
              ) : (
                <FlatList
                  data={reels}
                  numColumns={3}
                  keyExtractor={(item, index) => `reel-${item._id || index}`}
                  renderItem={renderReelItem}
                  scrollEnabled={false}
                  ListEmptyComponent={
                    <Text style={styles.emptyText}>No reels yet</Text>
                  }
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
  button: {
    backgroundColor: '#eee',
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 6,
    marginTop: 10,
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
    width: '63%',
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
