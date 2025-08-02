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
} from "react-native"
import * as ImagePicker from "expo-image-picker"
import axios from "axios"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { API_BASE_URL } from "../config/env"
import { useNavigation } from "@react-navigation/native"
import type { NativeStackNavigationProp } from "@react-navigation/native-stack"
import type { RootStackParamList } from "../types/navigation"
import PostDetailModal from "./PostDetailModal"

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
  }, [])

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

      console.log("ProfileScreen - Loading stored data:", {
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

      console.log("Fetching posts with token:", token ? "present" : "missing")

      if (!token) {
        console.log("No token found, cannot fetch posts")
        setPosts([])
        return
      }

      const response = await axios.get(`${API_BASE_URL}/user/post/my-posts`, {
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
      })

      console.log("Posts fetch response:", response.data)

      const postsData = response.data.posts ? response.data.posts.map((post: any) => ({
        ...post,
        username: storedUsername,
        createdAt: post.createdAt || new Date().toISOString(),
      })) : []

      setPosts(postsData)
    } catch (error: any) {
      console.error("Error fetching posts:", error.response?.data || error.message)
      
      // If we get a 401 or 404 error, it means the user token is invalid
      // Clear the stored auth data and redirect to login
      if (error.response?.status === 401 || error.response?.status === 404) {
        console.log("Invalid token detected, clearing auth data")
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
      const currentUserResponse = await axios.get(`${API_BASE_URL}/user/profile`, {
        headers: { Authorization: `Bearer ${token}` },
      })

      if (!currentUserResponse.data.success) return
      const currentUserId = currentUserResponse.data.user.userId

      console.log('Fetching connections for current user:', currentUserId)

      // Fetch all users and categorize them
      const response = await axios.get(`${API_BASE_URL}/user/all-users`, {
        headers: { Authorization: `Bearer ${token}` },
      })

      if (response.data.success) {
        const users = response.data.users
        console.log('Fetched users count:', users.length)
        console.log('Sample users:', users.slice(0, 3).map(u => ({ userId: u.userId, username: u.username })))

        // Categorize connections
        const myConnectionsList: any[] = []
        const connectorsList: any[] = []
        const turfmatesList: any[] = []

        for (const user of users) {
          // Skip if user doesn't have userId or is current user
          if (!user.userId || user.userId === currentUserId) continue

          try {
            // Check connection status
            const connectionResponse = await axios.get(
              `${API_BASE_URL}/user/connection-status/${user.userId}`,
              { headers: { Authorization: `Bearer ${token}` } }
            )

            const { isCurrentConnectedToTarget, isTargetConnectedToCurrent } = connectionResponse.data

            if (isCurrentConnectedToTarget && isTargetConnectedToCurrent) {
              // Both connected = Turfmate
              turfmatesList.push(user)
              console.log(`${user.username} added to Turfmates`)
            } else if (isCurrentConnectedToTarget) {
              // I connected to them = My Connection
              myConnectionsList.push(user)
              console.log(`${user.username} added to My Connections`)
            } else if (isTargetConnectedToCurrent) {
              // They connected to me = Connector
              connectorsList.push(user)
              console.log(`${user.username} added to Connectors`)
            }
          } catch (error) {
            console.error(`Error checking connection status for user ${user.userId}:`, error)
            // Continue with next user if connection check fails
            continue
          }
        }

        console.log('Final connection counts:')
        console.log('- My Connections:', myConnectionsList.length)
        console.log('- Connectors:', connectorsList.length)
        console.log('- Turfmates:', turfmatesList.length)

        setMyConnections(myConnectionsList)
        setConnectors(connectorsList)
        setTurfmates(turfmatesList)
      }
    } catch (error) {
      console.error("Error fetching connections data:", error)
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
          const response = await fetch(newProfilePhoto.uri)
          const blob = await response.blob()
          const fileName = newProfilePhoto.fileName || newProfilePhoto.uri.split("/").pop() || "profile.jpg"
          const fileType = blob.type || "image/jpeg"
          const file = new File([blob], fileName, { type: fileType })

          formData.append("profilePhoto", file)
          console.log("Adding profile photo to FormData:", {
            fileName: fileName,
            fileType: fileType,
            size: blob.size,
          })
        } catch (fileError) {
          console.error("Error creating file for upload:", fileError)
          Alert.alert("Error", "Failed to prepare image for upload")
          return
        }
      }

      const res = await axios.patch(`${API_BASE_URL}/user/update-profile`, formData, {
        headers: {
          "Content-Type": "multipart/form-data",
          Authorization: `Bearer ${token}`,
        },
      })

      console.log("Profile update response:", res.data)

      const { profilePhoto: updatedProfilePhoto, bio: updatedBio } = res.data.user

      setBio(updatedBio || "")
      await AsyncStorage.setItem("bio", updatedBio || "")

      if (updatedProfilePhoto) {
        const fullPhotoUrl = updatedProfilePhoto.startsWith("http")
          ? updatedProfilePhoto
          : `${API_BASE_URL}${updatedProfilePhoto}`

        console.log("Saving profile photo URL:", fullPhotoUrl)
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
  )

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
        <View style={[styles.header, isDesktop && styles.desktopHeader, !isDesktop && styles.mobileHeader]}>
          {isDesktop && (
            <TouchableOpacity onPress={handleGoBack} style={styles.backButton}>
              <Text style={styles.backButtonText}>← Back</Text>
            </TouchableOpacity>
          )}
          <Text style={[styles.headerTitle, isDesktop && styles.desktopHeaderTitle, !isDesktop && styles.mobileHeaderTitle]}>{username || "Profile"}</Text>
          {isDesktop && <View style={{ width: 60 }} />}
        </View>

        {/* Profile Section */}
        <View style={[styles.profileSection, isDesktop && styles.desktopProfileSection]}>
          <TouchableOpacity onPress={handleProfileImagePress} style={styles.profileImageContainer}>
            {newProfilePhoto ? (
              <Image source={{ uri: newProfilePhoto.uri }} style={styles.profileImage} />
            ) : profilePhoto ? (
              <Image source={{ uri: profilePhoto }} style={styles.profileImage} />
            ) : (
              <View style={styles.defaultProfileImage}>
                <Text style={styles.defaultProfileText}>{username?.[0]?.toUpperCase() || "U"}</Text>
              </View>
            )}
            {isEditingProfile && (
              <View style={styles.editPhotoOverlay}>
                <Text style={styles.editPhotoText}>📷</Text>
              </View>
            )}
          </TouchableOpacity>

          <View style={styles.profileInfo}>
            <View style={styles.statsContainer}>
              <View style={styles.statItem}>
                <Text style={[styles.statNumber, isDesktop && styles.desktopStatNumber]}>{posts.length}</Text>
                <Text style={[styles.statLabel, isDesktop && styles.desktopStatLabel]}>Posts</Text>
              </View>
              <TouchableOpacity 
                style={styles.statItem}
                onPress={() => {
                  setConnectionsModalType('myConnections')
                  setConnectionsModalVisible(true)
                }}
              >
                <Text style={[styles.statNumber, isDesktop && styles.desktopStatNumber]}>{myConnections.length}</Text>
                <Text style={[styles.statLabel, isDesktop && styles.desktopStatLabel]}>My Connections</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={styles.statItem}
                onPress={() => {
                  setConnectionsModalType('connectors')
                  setConnectionsModalVisible(true)
                }}
              >
                <Text style={[styles.statNumber, isDesktop && styles.desktopStatNumber]}>{connectors.length}</Text>
                <Text style={[styles.statLabel, isDesktop && styles.desktopStatLabel]}>Connectors</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={styles.statItem}
                onPress={() => {
                  setConnectionsModalType('turfmates')
                  setConnectionsModalVisible(true)
                }}
              >
                <Text style={[styles.statNumber, isDesktop && styles.desktopStatNumber]}>{turfmates.length}</Text>
                <Text style={[styles.statLabel, isDesktop && styles.desktopStatLabel]}>Turfmates</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Bio Section */}
        <View style={[styles.bioSection, isDesktop && styles.desktopBioSection]}>
          <Text style={[styles.displayName, isDesktop && styles.desktopDisplayName]}>{username}</Text>
          {isEditingProfile ? (
            <TextInput
              style={[styles.bioInput, isDesktop && styles.desktopBioInput]}
              value={bio}
              onChangeText={setBio}
              placeholder="Write something about yourself..."
              multiline
              maxLength={200}
            />
          ) : (
            <Text style={[styles.bioText, isDesktop && styles.desktopBioText]}>{bio || "No bio yet"}</Text>
          )}
          <Text style={styles.bioCounter}>{bio.length}/200</Text>
        </View>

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
              <TouchableOpacity style={styles.addPostButton} onPress={() => navigation.navigate("PostUpload")}>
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
                Share your first sports moment!
              </Text>
              <TouchableOpacity style={styles.emptyButton} onPress={() => navigation.navigate("PostUpload")}>
                <Text style={styles.emptyButtonText}>Create Post</Text>
              </TouchableOpacity>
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
      <Modal
        visible={connectionsModalVisible}
        animationType="slide"
        onRequestClose={() => setConnectionsModalVisible(false)}
      >
        <View style={styles.connectionsModalContainer}>
          <View style={styles.connectionsModalHeader}>
            <TouchableOpacity onPress={() => setConnectionsModalVisible(false)}>
              <Text style={styles.modalCloseButton}>✕</Text>
            </TouchableOpacity>
            <Text style={styles.connectionsModalTitle}>
              {connectionsModalType === 'myConnections' ? 'My Connections' :
               connectionsModalType === 'connectors' ? 'Connectors' : 'Turfmates'}
            </Text>
            <View style={{ width: 30 }} />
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
                  source={{ 
                    uri: item.profilePhoto ? 
                      `${API_BASE_URL}${item.profilePhoto}` : 
                      'https://via.placeholder.com/50'
                  }}
                  style={styles.connectionAvatar}
                />
                <View style={styles.connectionInfo}>
                  <Text style={styles.connectionUsername}>{item.username}</Text>
                  <Text style={styles.connectionUserId}>@{item.userId}</Text>
                </View>
              </TouchableOpacity>
            )}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.connectionsModalContent}
          />
        </View>
      </Modal>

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
            {profilePhoto ? (
              <Image source={{ uri: profilePhoto }} style={styles.modalProfileImage} />
            ) : (
              <View style={styles.modalDefaultProfileImage}>
                <Text style={styles.modalDefaultProfileText}>{username?.[0]?.toUpperCase() || "U"}</Text>
              </View>
            )}
            <Text style={styles.modalUsername}>{username}</Text>
          </View>
        </TouchableOpacity>
      </Modal>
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
