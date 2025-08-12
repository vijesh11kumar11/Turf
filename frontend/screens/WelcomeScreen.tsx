"use client"

import React, { useEffect, useState } from "react"
import { View, Text, StyleSheet, TouchableOpacity, Image, Dimensions, StatusBar, ScrollView, FlatList, ActivityIndicator } from "react-native"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { useNavigation, useFocusEffect } from "@react-navigation/native"
import type { NativeStackNavigationProp } from "@react-navigation/native-stack"
import type { RootStackParamList } from "../types/navigation"
import { logout } from "../utils/auth"
import axios from "axios"
import { API_BASE_URL } from "../config/env"
import PostLikeButton from "./PostLikeButton"
import PostComments from "./PostComments"
import NotificationFeed from "./NotificationFeed"
import ChatList from "./ChatList"
import SharePostModal from "./SharePostModal"

const { width, height } = Dimensions.get("window")
const isTablet = width > 768
const isDesktop = width > 1024

type NavigationProp = NativeStackNavigationProp<RootStackParamList, "Welcome">

interface User {
  _id: string;
  userId: string;
  username: string;
  profilePhoto?: string;
}

interface FeedPost {
  _id: string;
  imageUrl: string;
  caption?: string;
  user: User;
  likes: string[];
  isLiked: boolean;
  likesCount: number;
  createdAt: string;
}

const SafeWelcomeScreen = () => {
  const navigation = useNavigation<NavigationProp>()
  const [profileData, setProfileData] = useState<any>(null)
  const [feed, setFeed] = useState<FeedPost[]>([])
  const [feedLoading, setFeedLoading] = useState(true)
  const [showComments, setShowComments] = useState<string | null>(null)
  const [showNotifications, setShowNotifications] = useState(false)
  const [showMessages, setShowMessages] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const [messageUnreadCount, setMessageUnreadCount] = useState(0)
  const [currentOwnerId, setCurrentOwnerId] = useState<string>("")
  const [shareModalVisible, setShareModalVisible] = useState(false)
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null)

  const fetchProfileData = async () => {
    const username = await AsyncStorage.getItem("username")
    const profilePhoto = await AsyncStorage.getItem("profilePhoto")
    const bio = await AsyncStorage.getItem("bio")

    console.log("WelcomeScreen - Loading stored data:")
    console.log("Username:", username)
    console.log("Profile Photo:", profilePhoto)
    console.log("Bio:", bio)

    if ((!bio || bio === "null") && (!profilePhoto || profilePhoto === "null")) {
      console.log("WelcomeScreen - Profile data missing, fetching from server...")
      try {
        const token = await AsyncStorage.getItem("authToken")
        if (token && token !== 'null') {
          const response = await axios.get(`${API_BASE_URL}/user/profile`, {
            headers: { Authorization: `Bearer ${token}` },
          })

          if (response.data.success) {
            const serverBio = response.data.user.bio || ""
            const serverProfilePhoto = response.data.user.profilePhoto || ""

            await AsyncStorage.setItem("bio", serverBio)
            if (serverProfilePhoto) {
              const fullPhotoUrl = serverProfilePhoto.startsWith("http")
                ? serverProfilePhoto
                : `${API_BASE_URL}${serverProfilePhoto}`
              await AsyncStorage.setItem("profilePhoto", fullPhotoUrl)
            }

            setProfileData({
              username: username || "",
              profilePhoto: serverProfilePhoto
                ? serverProfilePhoto.startsWith("http")
                  ? serverProfilePhoto
                  : `${API_BASE_URL}${serverProfilePhoto}`
                : "",
              bio: serverBio || "",
            })
            return
          }
        }
      } catch (error: any) {
        console.log(
          "WelcomeScreen - Could not fetch profile data from server:",
          error.response?.data?.error || error.message,
        )
      }
    }

    setProfileData({
      username: username || "",
      profilePhoto: profilePhoto || "",
      bio: bio || "",
    })
  }

  const fetchFeed = async () => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      
      // Skip if no valid token
      if (!token || token === 'null') {
        console.log("WelcomeScreen - No valid token found, skipping feed fetch");
        return;
      }
      
      // Get current user profile to get their userId
      const currentUserRes = await axios.get(`${API_BASE_URL}/user/profile`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      
      const res = await axios.get(`${API_BASE_URL}/user/post/feed`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      
      // Filter out current user's own posts from the feed
      const allPosts = res.data.posts || [];
      const currentUserId = currentUserRes.data.user?.userId;
      
      if (currentUserId) {
        const filteredPosts = allPosts.filter((post: FeedPost) => post.user.userId !== currentUserId);
        setFeed(filteredPosts);
      } else {
        setFeed(allPosts);
      }
    } catch (err) {
      console.error('Error loading feed:', err);
    } finally {
      setFeedLoading(false);
    }
  };

  const fetchUnreadCount = async () => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      
      // Skip if no valid token
      if (!token || token === 'null') {
        console.log("WelcomeScreen - No valid token found, skipping unread count fetch");
        return;
      }
      
      const res = await axios.get(`${API_BASE_URL}/user/notifications/unread-count`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setUnreadCount(res.data.unreadCount || 0);
    } catch (err) {
      console.error('Error loading unread count:', err);
    }
  };

  const fetchMessageUnreadCount = async () => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      
      // Skip if no valid token
      if (!token || token === 'null') {
        console.log("WelcomeScreen - No valid token found, skipping message unread count fetch");
        return;
      }
      
      const res = await axios.get(`${API_BASE_URL}/user/messages/unread-count`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setMessageUnreadCount(res.data.unreadCount || 0);
    } catch (err) {
      console.error('Error loading message unread count:', err);
    }
  };

  const handleNotificationToggle = async () => {
    if (!showNotifications) {
      // Opening notifications - mark all as read
      try {
        const token = await AsyncStorage.getItem('authToken');
        await axios.patch(`${API_BASE_URL}/user/notifications/mark-all-read`, {}, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setUnreadCount(0); // Reset red dot
      } catch (err) {
        console.error('Error marking notifications as read:', err);
      }
    }
    setShowNotifications(!showNotifications);
    setShowMessages(false); // Close messages if open
  };

  const handleMessageToggle = () => {
    setShowMessages(!showMessages);
    setShowNotifications(false); // Close notifications if open
    if (!showMessages) {
      setMessageUnreadCount(0); // Reset message unread count when opening
    }
  };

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

  useEffect(() => {
    fetchProfileData()
    fetchFeed()
    fetchUnreadCount()
    fetchMessageUnreadCount()
    getCurrentOwnerId()
  }, [])

  useFocusEffect(
    React.useCallback(() => {
      fetchProfileData()
      fetchFeed()
      fetchUnreadCount()
      fetchMessageUnreadCount()
    }, []),
  )

  const handleProfileClick = () => {
    navigation.navigate("Profile")
  }

  const handleLogout = async () => {
    try {
      console.log('WelcomeScreen - Logging out user...');
      await logout();
      
      // Force navigation to reset completely to the login flow
      navigation.reset({
        index: 0,
        routes: [{ name: "RoleSelect" }],
      });
      
      console.log('WelcomeScreen - Navigation reset to RoleSelect');
    } catch (error) {
      console.error('WelcomeScreen - Error during logout:', error);
    }
  }

  const renderPost = ({ item }: { item: FeedPost }) => (
    <View style={styles.postContainer}>
      <View style={styles.postHeader}>
        <Image 
          source={{ uri: item.user.profilePhoto ? `${API_BASE_URL}${item.user.profilePhoto}` : 'https://via.placeholder.com/40' }} 
          style={styles.postAvatar} 
        />
        <TouchableOpacity 
          onPress={() => navigation.navigate('UserProfile', { 
            userId: item.user.userId, 
            username: item.user.username 
          })}
        >
          <Text style={styles.postUsername}>{item.user.username}</Text>
        </TouchableOpacity>
      </View>
      <Image source={{ uri: `${API_BASE_URL}${item.imageUrl}` }} style={styles.postImage} />
      
      <View style={styles.postActions}>
        <PostLikeButton 
          postId={item._id} 
          initialLiked={item.isLiked || false}
          initialLikesCount={item.likesCount || 0}
          onLikeChange={(liked: boolean, likesCount: number) => {
            setFeed(prevFeed => 
              prevFeed.map(post => 
                post._id === item._id ? { 
                  ...post, 
                  likes: liked 
                    ? [...(post.likes || []), item._id] 
                    : (post.likes || []).filter(id => id !== item._id)
                } : post
              )
            );
          }}
        />
        <TouchableOpacity 
          style={styles.commentButton}
          onPress={() => setShowComments(showComments === item._id ? null : item._id)}
        >
          <Text style={styles.commentButtonText}>💬 Comments</Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={styles.shareButton}
          onPress={() => {
            setSelectedPostId(item._id)
            setShareModalVisible(true)
          }}
        >
          <Text style={styles.shareButtonText}>↗ Share</Text>
        </TouchableOpacity>
      </View>
      
      {item.caption ? (
        <View style={styles.captionContainer}>
          <Text style={styles.captionText}>
            <TouchableOpacity 
              onPress={() => navigation.navigate('UserProfile', { 
                userId: item.user.userId, 
                username: item.user.username 
              })}
            >
              <Text style={styles.captionUsername}>{item.user.username}</Text>
            </TouchableOpacity>
            <Text> {item.caption}</Text>
          </Text>
        </View>
      ) : null}
      
      {showComments === item._id && (
        <PostComments postId={item._id} />
      )}
    </View>
  );

  const containerStyle = isDesktop
    ? styles.desktopContainer
    : isTablet
      ? styles.tabletContainer
      : styles.mobileContainer

  return (
    <ScrollView contentContainerStyle={[styles.scrollContainer, containerStyle]}>
      <StatusBar barStyle="dark-content" backgroundColor="#f8f9fa" />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerContent}>
          <View>
            <Text style={[styles.title, isDesktop && styles.desktopTitle]}>🎉 Welcome to TurfBook!</Text>
            <Text style={[styles.subtitle, isDesktop && styles.desktopSubtitle]}>Your sports social network is ready</Text>
          </View>
          <View style={styles.headerButtons}>
            <TouchableOpacity 
              style={styles.notificationButton}
              onPress={() => navigation.navigate('Search')}
            >
              <Text style={styles.notificationIcon}>🔍</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={styles.notificationButton}
              onPress={handleMessageToggle}
            >
              <Text style={styles.notificationIcon}>💬</Text>
              {messageUnreadCount > 0 && (
                <View style={styles.redDot}>
                  <Text style={styles.redDotText}>{messageUnreadCount > 9 ? '9+' : messageUnreadCount}</Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity 
              style={styles.notificationButton}
              onPress={handleNotificationToggle}
            >
              <Text style={styles.notificationIcon}>🔔</Text>
              {unreadCount > 0 && (
                <View style={styles.redDot}>
                  <Text style={styles.redDotText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Notifications Panel */}
      {showNotifications && (
        <View style={styles.notificationsPanel}>
          <View style={styles.notificationsHeader}>
            <Text style={styles.notificationsTitle}>Notifications</Text>
            <TouchableOpacity onPress={() => setShowNotifications(false)}>
              <Text style={styles.closeButton}>✕</Text>
            </TouchableOpacity>
          </View>
          <NotificationFeed />
        </View>
      )}

      {/* Messages Panel */}
      {showMessages && (
        <View style={styles.notificationsPanel}>
          <View style={styles.notificationsHeader}>
            <Text style={styles.notificationsTitle}>Messages</Text>
            <TouchableOpacity onPress={() => setShowMessages(false)}>
              <Text style={styles.closeButton}>✕</Text>
            </TouchableOpacity>
          </View>
          <ChatList />
        </View>
      )}

      {/* Profile Section */}
      <View style={[styles.profileSection, isDesktop && styles.desktopProfileSection]}>
        <TouchableOpacity onPress={handleProfileClick} style={styles.profileContainer}>
          {profileData && profileData.profilePhoto ? (
            <Image source={{ uri: profileData.profilePhoto }} style={styles.profileImage} />
          ) : (
            <View style={styles.defaultProfile}>
              <Text style={styles.profileInitial}>{profileData?.username?.[0]?.toUpperCase() || "U"}</Text>
            </View>
          )}
        </TouchableOpacity>

        <View style={styles.profileInfo}>
          <Text style={[styles.username, isDesktop && styles.desktopUsername]}>{profileData?.username || "User"}</Text>
          <Text style={[styles.bio, isDesktop && styles.desktopBio]}>
            {profileData?.bio || "Welcome to your sports journey!"}
          </Text>
        </View>
      </View>

      {/* Quick Actions */}
      <View style={[styles.actionsGrid, isDesktop && styles.desktopActionsGrid]}>
        <TouchableOpacity
          style={[styles.actionCard, styles.primaryAction]}
          onPress={() => navigation.navigate("Profile")}
        >
          <Text style={styles.actionIcon}>👤</Text>
          <Text style={styles.actionTitle}>My Profile</Text>
          <Text style={styles.actionSubtitle}>Edit profile & posts</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionCard, styles.secondaryAction]}
          onPress={() => navigation.navigate("PostUpload", { ownerId: currentOwnerId })}
        >
          <Text style={styles.actionIcon}>📸</Text>
          <Text style={styles.actionTitle}>Share Post</Text>
          <Text style={styles.actionSubtitle}>Upload your moment</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.actionCard, styles.tertiaryAction]}>
          <Text style={styles.actionIcon}>🏟️</Text>
          <Text style={styles.actionTitle}>Book Turf</Text>
          <Text style={styles.actionSubtitle}>Find nearby turfs</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.actionCard, styles.quaternaryAction]}>
          <Text style={styles.actionIcon}>👥</Text>
          <Text style={styles.actionTitle}>Community</Text>
          <Text style={styles.actionSubtitle}>Connect with players</Text>
        </TouchableOpacity>
      </View>

      {/* Feed Section */}
      <View style={styles.feedSection}>
        <Text style={[styles.feedTitle, isDesktop && styles.desktopFeedTitle]}>Recent Posts</Text>
        {feedLoading ? (
          <ActivityIndicator size="large" color="#007AFF" style={styles.feedLoader} />
        ) : (
          <FlatList
            data={feed}
            keyExtractor={(item) => item._id}
            renderItem={renderPost}
            style={styles.feedList}
            showsVerticalScrollIndicator={false}
            scrollEnabled={false}
          />
        )}
      </View>

      {/* Logout Button */}
      <TouchableOpacity style={[styles.logoutButton, isDesktop && styles.desktopLogoutButton]} onPress={handleLogout}>
        <Text style={styles.logoutText}>Logout</Text>
      </TouchableOpacity>

      {/* Share Post Modal */}
      <SharePostModal
        postId={selectedPostId || ''}
        isVisible={shareModalVisible}
        onClose={() => {
          setShareModalVisible(false)
          setSelectedPostId(null)
        }}
      />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  scrollContainer: {
    flexGrow: 1,
    backgroundColor: "#f8f9fa",
  },
  mobileContainer: {
    padding: 20,
  },
  tabletContainer: {
    padding: 40,
    alignItems: "center",
  },
  desktopContainer: {
    padding: 60,
    alignItems: "center",
    maxWidth: 1200,
    alignSelf: "center",
  },
  header: {
    alignItems: "center",
    marginBottom: 30,
  },
  headerContent: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    width: "100%",
  },
  headerButtons: {
    flexDirection: "row",
    alignItems: "center",
  },
  notificationButton: {
    padding: 10,
    borderRadius: 20,
    backgroundColor: "#e3f2fd",
    position: "relative",
    marginLeft: 10,
  },
  notificationIcon: {
    fontSize: 24,
  },
  redDot: {
    position: "absolute",
    top: 5,
    right: 5,
    backgroundColor: "#ff4444",
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  redDotText: {
    color: "white",
    fontSize: 12,
    fontWeight: "bold",
  },
  notificationsPanel: {
    backgroundColor: "#ffffff",
    borderRadius: 10,
    margin: 10,
    padding: 15,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
    maxHeight: 400,
  },
  notificationsHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: "#e0e0e0",
    paddingBottom: 10,
  },
  notificationsTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#333",
  },
  closeButton: {
    fontSize: 20,
    color: "#666",
    padding: 5,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#2c3e50",
    textAlign: "center",
    marginBottom: 8,
  },
  desktopTitle: {
    fontSize: 36,
  },
  subtitle: {
    fontSize: 16,
    color: "#7f8c8d",
    textAlign: "center",
  },
  desktopSubtitle: {
    fontSize: 18,
  },
  profileSection: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ffffff",
    padding: 20,
    borderRadius: 16,
    marginBottom: 30,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  desktopProfileSection: {
    width: "100%",
    maxWidth: 600,
  },
  profileContainer: {
    marginRight: 16,
  },
  profileImage: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 3,
    borderColor: "#3498db",
  },
  defaultProfile: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#3498db",
    justifyContent: "center",
    alignItems: "center",
  },
  profileInitial: {
    fontSize: 32,
    color: "#ffffff",
    fontWeight: "bold",
  },
  profileInfo: {
    flex: 1,
  },
  username: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#2c3e50",
    marginBottom: 4,
  },
  desktopUsername: {
    fontSize: 24,
  },
  bio: {
    fontSize: 14,
    color: "#7f8c8d",
    lineHeight: 20,
  },
  desktopBio: {
    fontSize: 16,
  },
  actionsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginBottom: 30,
  },
  desktopActionsGrid: {
    width: "100%",
    maxWidth: 800,
    justifyContent: "center",
    gap: 20,
  },
  actionCard: {
    width: width > 768 ? "48%" : "48%",
    backgroundColor: "#ffffff",
    padding: 20,
    borderRadius: 16,
    alignItems: "center",
    marginBottom: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryAction: {
    borderLeftWidth: 4,
    borderLeftColor: "#3498db",
  },
  secondaryAction: {
    borderLeftWidth: 4,
    borderLeftColor: "#e74c3c",
  },
  tertiaryAction: {
    borderLeftWidth: 4,
    borderLeftColor: "#2ecc71",
  },
  quaternaryAction: {
    borderLeftWidth: 4,
    borderLeftColor: "#f39c12",
  },
  actionIcon: {
    fontSize: 32,
    marginBottom: 8,
  },
  actionTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#2c3e50",
    marginBottom: 4,
  },
  actionSubtitle: {
    fontSize: 12,
    color: "#7f8c8d",
    textAlign: "center",
  },
  logoutButton: {
    backgroundColor: "#e74c3c",
    paddingVertical: 12,
    paddingHorizontal: 30,
    borderRadius: 25,
    alignSelf: "center",
  },
  desktopLogoutButton: {
    paddingVertical: 16,
    paddingHorizontal: 40,
  },
  logoutText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "bold",
  },
  // Feed Styles
  feedSection: {
    marginBottom: 30,
    width: '100%',
  },
  feedTitle: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#2c3e50",
    marginBottom: 20,
    textAlign: 'center',
  },
  desktopFeedTitle: {
    fontSize: 26,
  },
  feedLoader: {
    marginVertical: 20,
  },
  feedList: {
    width: '100%',
  },
  // Post Styles
  postContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    marginBottom: 20,
    overflow: 'hidden',
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  postAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
  },
  postUsername: {
    fontWeight: 'bold',
    fontSize: 16,
    color: '#3498db',
  },
  postImage: {
    width: '100%',
    height: 250,
  },
  postActions: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  commentButton: {
    marginLeft: 15,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  commentButtonText: {
    color: '#007AFF',
    fontWeight: '500',
  },
  shareButton: {
    marginLeft: 15,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  shareButtonText: {
    color: '#007AFF',
    fontWeight: '500',
  },
  captionContainer: {
    paddingHorizontal: 15,
    paddingVertical: 10,
  },
  captionText: {
    lineHeight: 18,
    fontSize: 14,
    color: '#2c3e50',
  },
  captionUsername: {
    fontWeight: 'bold',
    color: '#3498db',
  },
})

export default SafeWelcomeScreen
