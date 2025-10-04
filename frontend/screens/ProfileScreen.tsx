"use client"

import { useEffect, useState } from "react"
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Image,
  Alert,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  StatusBar,
  FlatList,
  Modal,
  RefreshControl,
  Platform,
} from "react-native"
import * as ImagePicker from "expo-image-picker"
import axios from "axios"
import AsyncStorage from "@react-native-async-storage/async-storage"
// API_BASE_URL no longer needed directly; use resolveMediaUrl for media
import resolveMediaUrl from "../utils/media"
import api from "../services/api"
import { appendFormFile } from "../utils/upload"
import { useNavigation } from "@react-navigation/native"
import type { NativeStackNavigationProp } from "@react-navigation/native-stack"
import type { RootStackParamList } from "../types/navigation"
import PostDetailModal from "./PostDetailModal"
import ConnectionsModal from "../components/profile/ConnectionsModal"
import ProfileImageModal from "../components/profile/ProfileImageModal"
import ProfilePostsGrid from "../components/profile/ProfilePostsGrid"
import ProfileHeader from "../components/profile/ProfileHeader"
import ProfileAvatarStats from "../components/profile/ProfileAvatarStats"
import ProfileBioSection from "../components/profile/ProfileBioSection"

const { width, height } = Dimensions.get("window")
const isTablet = width > 768
const isDesktop = width > 1024
const ITEM_SIZE = isDesktop ? (width - 120) / 4 : isTablet ? (width - 80) / 3 : (width - 60) / 3

type NavigationProp = NativeStackNavigationProp<RootStackParamList, "Profile">

interface Post {
  _id: string
  imageUrl: string
  caption: string
  likesCount?: number
  createdAt: string
  username?: string
}

const EnhancedProfileScreen = () => {
  const navigation = useNavigation<NavigationProp>()
  const [username, setUsername] = useState("")
  const [bio, setBio] = useState("")
  const [profilePhoto, setProfilePhoto] = useState("")
  const [newProfilePhoto, setNewProfilePhoto] = useState<any>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [posts, setPosts] = useState<Post[]>([])
  const [isEditingProfile, setIsEditingProfile] = useState(false)
  const [activeTab, setActiveTab] = useState<"posts" | "reels">("posts")
  const [modalVisible, setModalVisible] = useState(false)
  const [selectedPostIndex, setSelectedPostIndex] = useState(0)
  const [profileImageModalVisible, setProfileImageModalVisible] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [currentOwnerId, setCurrentOwnerId] = useState<string>("")
  
  // Connection states
  const [myConnections, setMyConnections] = useState<any[]>([])
  const [connectors, setConnectors] = useState<any[]>([])
  const [turfmates, setTurfmates] = useState<any[]>([])
  const [connectionsModalVisible, setConnectionsModalVisible] = useState(false)
  const [connectionsModalType, setConnectionsModalType] = useState<'myConnections' | 'connectors' | 'turfmates'>('myConnections')

  useEffect(() => {
    fetchProfileData()
    fetchPosts()
    fetchConnectionsData()
    getCurrentOwnerId()
  }, [])

  const getCurrentOwnerId = async () => {
    try {
      const ownerId = await AsyncStorage.getItem('ownerId');
      if (ownerId) {
        setCurrentOwnerId(ownerId);
      }
    } catch (error) {
      console.error('Error getting ownerId:', error);
    }
  }

  // Add focus listener to refresh posts when returning to this screen
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      // Refresh posts when screen comes into focus (e.g., returning from PostUpload)
      fetchPosts()
    })

    return unsubscribe
  }, [navigation])

  const fetchProfileData = async () => {
    try {
      const storedUsername = await AsyncStorage.getItem("username")
      const storedBio = await AsyncStorage.getItem("bio")
      const storedProfilePhoto = await AsyncStorage.getItem("profilePhoto")

  if(__DEV__) console.log("ProfileScreen - Loading stored data:", {
        username: storedUsername,
        bio: storedBio,
        profilePhoto: storedProfilePhoto,
      })

      setUsername(storedUsername || "")
      setBio(storedBio || "")
      setProfilePhoto(storedProfilePhoto || "")
    } catch (error) {
      console.error("Error loading profile data:", error)
    }
  }

  const fetchPosts = async () => {
    try {
      const token = await AsyncStorage.getItem("authToken")
      const storedUsername = await AsyncStorage.getItem("username")

  if(__DEV__) console.log("Fetching posts with token:", token ? "present" : "missing")

      if (!token) {
  if(__DEV__) console.log("No token found, cannot fetch posts")
        setPosts([])
        return
      }

      const response = await api.get(`/user/post/my-posts`)

  if(__DEV__) console.log("Posts fetch response:", response.data)

      const postsData = response.data.posts ? response.data.posts.map((post: any) => ({
        ...post,
        username: storedUsername,
        createdAt: post.createdAt || new Date().toISOString(),
        likesCount: post.likes?.length || post.likesCount || 0,
      })) : []

      setPosts(postsData)
    } catch (error: any) {
      console.error("Error fetching posts:", error.response?.data || error.message)
      
      // If we get a 401 or 404 error, it means the user token is invalid
      // Clear the stored auth data and redirect to login
      if (error.response?.status === 401 || error.response?.status === 404) {
  if(__DEV__) console.log("Invalid token detected, clearing auth data")
        await AsyncStorage.multiRemove(['authToken', 'username', 'bio', 'profilePhoto'])
        Alert.alert(
          "Session Expired", 
          "Please log in again to continue.",
          [{ text: "OK", onPress: () => navigation.navigate("Welcome") }]
        )
        return
      }
      
      setPosts([])
    }
  }

  const fetchConnectionsData = async () => {
    try {
      const token = await AsyncStorage.getItem("authToken")
      if (!token) return

      // Get current user profile first
      const currentUserResponse = await api.get(`/user/profile`)

      if (!currentUserResponse.data.success) return
      const currentUserId = currentUserResponse.data.user.userId

  if(__DEV__) console.log('Fetching connections for current user:', currentUserId)

      // Use the new getUserConnections endpoint for current user
      const connectionsResponse = await api.get(`/user/connections/${currentUserId}`)

      if (connectionsResponse.data.success) {
        const { myConnections, connectors, turfmates } = connectionsResponse.data

        if(__DEV__){
          console.log('ProfileScreen - Connection counts from backend:')
          console.log('- My Connections:', myConnections.length)
          console.log('- Connectors:', connectors.length)
          console.log('- Turfmates:', turfmates.length)
        }

        setMyConnections(myConnections)
        setConnectors(connectors)
        setTurfmates(turfmates)
      }
    } catch (error) {
      console.error("Error fetching connections data:", error)
      // Fallback to empty arrays if endpoint fails
      setMyConnections([])
      setConnectors([])
      setTurfmates([])
    }
  }

  const pickProfilePhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    })

    if (!result.canceled && result.assets.length > 0) {
      const selected = result.assets[0]
      setNewProfilePhoto(selected)
      Alert.alert("Photo Selected", 'Photo selected! Click "Save Changes" to update your profile.')
    }
  }

  const handleProfileImagePress = () => {
    if (isEditingProfile) {
      pickProfilePhoto()
    } else {
      setProfileImageModalVisible(true)
    }
  }

  const handleUpdateProfile = async () => {
    try {
      setIsUploading(true)

      const token = await AsyncStorage.getItem("authToken")
      if (!token) {
        return Alert.alert("Error", "Please log in first")
      }

      const formData = new FormData()
      formData.append("bio", bio || "")

      if (newProfilePhoto) {
        try {
          const fileName = newProfilePhoto.fileName || newProfilePhoto.uri.split("/").pop() || "profile.jpg"
          const fallbackType = "image/jpeg"
          await appendFormFile(formData, "profilePhoto", newProfilePhoto.uri, {
            name: fileName,
            type: fallbackType,
          })
        } catch (fileError) {
          console.error("Error preparing image for upload:", fileError)
          Alert.alert("Error", "Failed to prepare image for upload")
          return
        }
      }

      const res = await api.patch(`/user/update-profile`, formData)

      console.log("Profile update response:", res.data)

      const { profilePhoto: updatedProfilePhoto, bio: updatedBio } = res.data.user

      setBio(updatedBio || "")
      await AsyncStorage.setItem("bio", updatedBio || "")

      if (updatedProfilePhoto) {
        const fullPhotoUrl = resolveMediaUrl(updatedProfilePhoto) || updatedProfilePhoto

  if(__DEV__) console.log("Saving profile photo URL:", fullPhotoUrl)
        await AsyncStorage.setItem("profilePhoto", fullPhotoUrl)
        setProfilePhoto(fullPhotoUrl)
        setNewProfilePhoto(null)
      } else {
        setNewProfilePhoto(null)
      }

      setIsEditingProfile(false)
      Alert.alert("Success", "Profile updated successfully!")
    } catch (err: any) {
      console.error("Error updating profile:", err)
      Alert.alert("Error", err.response?.data?.error || "Failed to update profile")
    } finally {
      setIsUploading(false)
    }
  }

  const handleGoBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack()
    } else {
      navigation.navigate("Welcome")
    }
  }

  const handlePostPress = (index: number) => {
    setSelectedPostIndex(index)
    setModalVisible(true)
  }

  const onRefresh = async () => {
    setRefreshing(true)
    try {
      await Promise.all([fetchProfileData(), fetchPosts()])
    } catch (error) {
      console.error("Error refreshing data:", error)
    } finally {
      setRefreshing(false)
    }
  }

  // moved into ProfilePostsGrid

  const containerStyle = isDesktop
    ? styles.desktopContainer
    : isTablet
      ? styles.tabletContainer
      : styles.mobileContainer

  return (
    <>
      <ScrollView 
        style={styles.container} 
        contentContainerStyle={containerStyle}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#3498db']} // Android
            tintColor="#3498db" // iOS
            title="Pull to refresh" // iOS
            titleColor="#3498db" // iOS
          />
        }
      >
        <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />

        {/* Header */}
        <ProfileHeader
          styles={styles}
          isDesktop={isDesktop}
          title={username || "Profile"}
          showBack={!!isDesktop}
          onBack={handleGoBack}
        />

        {/* Profile Section */}
        <ProfileAvatarStats
          styles={styles}
          isDesktop={isDesktop}
          profilePhoto={newProfilePhoto ? newProfilePhoto.uri : (profilePhoto ? resolveMediaUrl(profilePhoto) : undefined)}
          defaultLetter={username?.[0]?.toUpperCase() || 'U'}
          isEditable={isEditingProfile}
          onPressAvatar={handleProfileImagePress}
          stats={[
            { label: 'Posts', count: posts.length },
            { label: 'My Connections', count: myConnections.length, onPress: () => { setConnectionsModalType('myConnections'); setConnectionsModalVisible(true); } },
            { label: 'Connectors', count: connectors.length, onPress: () => { setConnectionsModalType('connectors'); setConnectionsModalVisible(true); } },
            { label: 'Turfmates', count: turfmates.length, onPress: () => { setConnectionsModalType('turfmates'); setConnectionsModalVisible(true); } },
          ]}
        />

        {/* Bio Section */}
        <ProfileBioSection
          styles={styles}
          isDesktop={isDesktop}
          username={username}
          bio={bio}
          isEditing={isEditingProfile}
          setBio={setBio}
          maxLength={200}
          showCounter
        />

        {/* Action Buttons */}
        <View style={[styles.actionButtons, isDesktop && styles.desktopActionButtons]}>
          {isEditingProfile ? (
            <View style={styles.actionButtonsRow}>
              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => {
                  setIsEditingProfile(false)
                  setNewProfilePhoto(null)
                  fetchProfileData() // Reset to original data
                }}
              >
                <Text style={styles.actionButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveButton, isUploading && styles.buttonDisabled]}
                onPress={handleUpdateProfile}
                disabled={isUploading}
              >
                <Text style={styles.saveButtonText}>{isUploading ? "Saving..." : "Save Changes"}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.actionButtonsRow}>
              <TouchableOpacity style={styles.actionButton} onPress={() => setIsEditingProfile(true)}>
                <Text style={styles.actionButtonText}>Edit Profile</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.addPostButton} onPress={() => navigation.navigate("PostUpload", { ownerId: currentOwnerId })}>
                <Text style={styles.addPostButtonText}>+ Add Post</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Tab Navigation */}
        <View style={styles.tabContainer}>
          <TouchableOpacity
            style={[styles.tab, activeTab === "posts" && styles.activeTab]}
            onPress={() => setActiveTab("posts")}
          >
            <Text style={[styles.tabIcon, activeTab === "posts" && styles.activeTabIcon]}>⊞</Text>
            <Text style={[styles.tabText, activeTab === "posts" && styles.activeTabText]}>Posts</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === "reels" && styles.activeTab]}
            onPress={() => setActiveTab("reels")}
          >
            <Text style={[styles.tabIcon, activeTab === "reels" && styles.activeTabIcon]}>▶</Text>
            <Text style={[styles.tabText, activeTab === "reels" && styles.activeTabText]}>Reels</Text>
          </TouchableOpacity>
        </View>

        {/* Posts Grid */}
        <View style={styles.postsContainer}>
          <ProfilePostsGrid
            styles={styles}
            posts={posts}
            itemSize={ITEM_SIZE}
            numColumns={isDesktop ? 4 : isTablet ? 3 : 3}
            onPressPost={handlePostPress}
            onCreatePost={() => navigation.navigate("PostUpload", { ownerId: currentOwnerId })}
            isDesktop={isDesktop}
          />
        </View>
      </ScrollView>

      {/* Post Detail Modal */}
      <PostDetailModal
        visible={modalVisible}
        posts={posts}
        initialPostIndex={selectedPostIndex}
        onClose={() => setModalVisible(false)}
        onPostDeleted={(postId) => {
          setPosts(posts.filter(post => post._id !== postId));
          setModalVisible(false);
        }}
        onCaptionUpdated={(postId, newCaption) => {
          setPosts(posts.map(post => 
            post._id === postId ? { ...post, caption: newCaption } : post
          ));
        }}
      />

      {/* Connections Modal */}
      <ConnectionsModal
        visible={connectionsModalVisible}
        onClose={() => setConnectionsModalVisible(false)}
        styles={styles}
        type={connectionsModalType}
        myConnections={myConnections}
        connectors={connectors}
        turfmates={turfmates}
        onSelectUser={({ userId, username }) => {
          setConnectionsModalVisible(false)
          navigation.navigate('UserProfile', { userId, username })
        }}
      />

      {/* Profile Image Modal */}
      <ProfileImageModal
        visible={profileImageModalVisible}
        onClose={() => setProfileImageModalVisible(false)}
        styles={styles}
        profilePhoto={profilePhoto}
        username={username}
      />
    </>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  mobileContainer: {
    padding: 16,
    paddingTop: 50, // Added padding for mobile to avoid taskbar congestion
  },
  tabletContainer: {
    padding: 24,
  },
  desktopContainer: {
    padding: 40,
    maxWidth: 1200,
    alignSelf: "center",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 24,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#efefef",
  },
  mobileHeader: {
    justifyContent: "center",
  },
  desktopHeader: {
    marginBottom: 32,
  },
  backButton: {
    padding: 8,
    backgroundColor: "#f8f9fa",
    borderRadius: 8,
  },
  backButtonText: {
    fontSize: 16,
    color: "#3498db",
    fontWeight: "600",
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#262626",
  },
  mobileHeaderTitle: {
    textAlign: "center",
    flex: 1,
  },
  desktopHeaderTitle: {
    fontSize: 24,
  },
  editButton: {
    padding: 8,
    backgroundColor: "#3498db",
    borderRadius: 8,
  },
  editButtonText: {
    fontSize: 14,
    color: "#ffffff",
    fontWeight: "600",
  },
  profileSection: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 24,
  },
  desktopProfileSection: {
    marginBottom: 32,
  },
  profileImageContainer: {
    position: "relative",
    marginRight: 24,
  },
  profileImage: {
    width: 86,
    height: 86,
    borderRadius: 43,
    borderWidth: 2,
    borderColor: "#3498db",
  },
  defaultProfileImage: {
    width: 86,
    height: 86,
    borderRadius: 43,
    backgroundColor: "#3498db",
    justifyContent: "center",
    alignItems: "center",
  },
  defaultProfileText: {
    fontSize: 32,
    color: "#ffffff",
    fontWeight: "bold",
  },
  editPhotoOverlay: {
    position: "absolute",
    bottom: 0,
    right: 0,
    backgroundColor: "#3498db",
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  editPhotoText: {
    fontSize: 14,
  },
  profileInfo: {
    flex: 1,
  },
  statsContainer: {
    flexDirection: "row",
    justifyContent: "space-around",
  },
  statItem: {
    alignItems: "center",
  },
  statNumber: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#262626",
  },
  desktopStatNumber: {
    fontSize: 22,
  },
  statLabel: {
    fontSize: 13,
    color: "#8e8e8e",
    marginTop: 2,
  },
  desktopStatLabel: {
    fontSize: 15,
  },
  bioSection: {
    marginBottom: 24,
  },
  desktopBioSection: {
    marginBottom: 32,
  },
  displayName: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#262626",
    marginBottom: 8,
  },
  desktopDisplayName: {
    fontSize: 18,
  },
  bioText: {
    fontSize: 14,
    color: "#262626",
    lineHeight: 20,
  },
  desktopBioText: {
    fontSize: 16,
  },
  bioInput: {
    borderWidth: 1,
    borderColor: "#dbdbdb",
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    minHeight: 80,
    textAlignVertical: "top",
  },
  desktopBioInput: {
    fontSize: 16,
  },
  bioCounter: {
    fontSize: 12,
    color: "#8e8e8e",
    textAlign: "right",
    marginTop: 4,
  },
  actionButtons: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 24,
  },
  actionButtonsRow: {
    flexDirection: "row",
    gap: 8,
    flex: 1,
  },
  desktopActionButtons: {
    marginBottom: 32,
  },
  actionButton: {
    flex: 1,
    backgroundColor: "#f0f0f0",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
    minWidth: 0,
  },
  actionButtonText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#262626",
  },
  addPostButton: {
    backgroundColor: "#3498db",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  addPostButtonText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#ffffff",
  },
  saveButton: {
    flex: 2,
    backgroundColor: "#2ecc71",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  saveButtonText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#ffffff",
  },
  buttonDisabled: {
    backgroundColor: "#bdc3c7",
  },
  tabContainer: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#efefef",
    marginBottom: 16,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  activeTab: {
    borderBottomColor: "#262626",
  },
  tabIcon: {
    fontSize: 18,
    color: "#8e8e8e",
    marginRight: 8,
  },
  activeTabIcon: {
    color: "#262626",
  },
  tabText: {
    fontSize: 14,
    color: "#8e8e8e",
  },
  activeTabText: {
    color: "#262626",
    fontWeight: "600",
  },
  postsContainer: {
    flex: 1,
  },
  postsGrid: {
    gap: 2,
  },
  postItem: {
    position: "relative",
    margin: 1,
  },
  postImage: {
    width: "100%",
    height: "100%",
    borderRadius: 4,
  },
  postOverlay: {
    position: "absolute",
    top: 8,
    right: 8,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  likesText: {
    color: "white",
    fontSize: 12,
    fontWeight: "bold",
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 60,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#262626",
    marginBottom: 8,
  },
  desktopEmptyTitle: {
    fontSize: 26,
  },
  emptySubtitle: {
    fontSize: 16,
    color: "#8e8e8e",
    marginBottom: 24,
  },
  desktopEmptySubtitle: {
    fontSize: 18,
  },
  emptyButton: {
    backgroundColor: "#3498db",
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  emptyButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "600",
  },
  // Profile Image Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.9)",
    justifyContent: "center",
    alignItems: "center",
  },
  profileImageModalContainer: {
    alignItems: "center",
    padding: 20,
  },
  modalProfileImage: {
    width: 300,
    height: 300,
    borderRadius: 150,
    borderWidth: 3,
    borderColor: "#3498db",
  },
  modalDefaultProfileImage: {
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: "#3498db",
    justifyContent: "center",
    alignItems: "center",
  },
  modalDefaultProfileText: {
    fontSize: 120,
    color: "#ffffff",
    fontWeight: "bold",
  },
  modalUsername: {
    color: "white",
    fontSize: 24,
    fontWeight: "bold",
    marginTop: 20,
  },
  // Connections Modal Styles
  connectionsModalContainer: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  connectionsModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    paddingTop: 50,
  },
  modalCloseButton: {
    fontSize: 24,
    color: '#666',
    width: 30,
    textAlign: 'center',
  },
  connectionsModalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  connectionsModalContent: {
    padding: 20,
  },
  connectionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  connectionAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginRight: 15,
    backgroundColor: '#f0f0f0',
  },
  connectionInfo: {
    flex: 1,
  },
  connectionUsername: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 2,
  },
  connectionUserId: {
    fontSize: 14,
    color: '#666',
  },
})

export default EnhancedProfileScreen
