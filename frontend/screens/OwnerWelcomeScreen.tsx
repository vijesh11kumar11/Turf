import React, { useEffect, useState, useRef } from "react"
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  StatusBar,
  Image,
  FlatList,
  RefreshControl,
  Modal,
} from "react-native"
import { useNavigation, useFocusEffect } from "@react-navigation/native"
import type { NativeStackNavigationProp } from "@react-navigation/native-stack"
import type { RootStackParamList } from "../types/navigation"
import AsyncStorage from "@react-native-async-storage/async-storage"
import api from "../services/api"
import { resolveMediaUrl } from "../utils/media"
import { logout } from "../utils/auth"
import OwnerChatListScreen from "./OwnerChatListScreen"
import NotificationFeed from "./NotificationFeed"

const { width, height } = Dimensions.get("window")
const isTablet = width > 768
const isDesktop = width > 1024

type NavigationProp = NativeStackNavigationProp<RootStackParamList, "OwnerWelcome">

interface TurfPost {
  _id: string;
  mediaUrl: string;
  caption?: string;
  ownerId: any;
  likes: string[];
  likesCount: number;
  createdAt: string;
  mediaType: 'image' | 'video';
}

const OwnerWelcomeScreen = () => {
  const navigation = useNavigation<NavigationProp>()
  const [ownerData, setOwnerData] = useState<any>(null)
  const [feed, setFeed] = useState<TurfPost[]>([])
  const [feedLoading, setFeedLoading] = useState(true)
  const [showNotifications, setShowNotifications] = useState(false)
  const [showMessages, setShowMessages] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const [messageUnreadCount, setMessageUnreadCount] = useState(0)
  const [currentOwnerId, setCurrentOwnerId] = useState<string>("")
  const [refreshing, setRefreshing] = useState(false)
  const [showProfileReminder, setShowProfileReminder] = useState(false)
  const [profileCompleted, setProfileCompleted] = useState(true)
  const snoozeUntilRef = useRef<number>(0)
  const intervalRef = useRef<any>(null)
  const [bannerSnoozedUntil, setBannerSnoozedUntil] = useState<number>(0)

  useEffect(() => {
    fetchOwnerData()
    fetchTurfFeed()
    fetchUnreadCount()
    getCurrentOwnerId()
    setupReminderLoop()
    return () => { if(intervalRef.current) clearInterval(intervalRef.current) }
  }, [])

  useFocusEffect(
    React.useCallback(() => {
      fetchOwnerData()
      fetchTurfFeed()
      fetchUnreadCount()
    }, []),
  )

  const getCurrentOwnerId = async () => {
    try {
      const ownerId = await AsyncStorage.getItem('ownerId');
      if (ownerId) {
        setCurrentOwnerId(ownerId);
      }
      const storedCompleted = await AsyncStorage.getItem('ownerProfileCompleted')
      if(storedCompleted === 'true') setProfileCompleted(true)
    } catch (error) {
      console.error('Error getting ownerId:', error);
    }
  }

  const fetchOwnerData = async () => {
    try {
      const ownerId = await AsyncStorage.getItem('ownerId')
      const turfName = await AsyncStorage.getItem('turfName')
      const email = await AsyncStorage.getItem('userEmail')
      const storedCompleted = await AsyncStorage.getItem('ownerProfileCompleted')
      if(storedCompleted === 'true') setProfileCompleted(true)

      if (ownerId) {
        // Try to fetch fresh owner data from server
        try {
          const response = await api.get(`/turf/${ownerId}/profile`)
          setOwnerData(response.data)
          if(response.data?.owner?.profileCompleted){
            setProfileCompleted(true)
            await AsyncStorage.setItem('ownerProfileCompleted','true')
          } else if(storedCompleted !== 'true') {
            setProfileCompleted(false)
          }
        } catch (error) {
          // Fallback to stored data
          setOwnerData({
            ownerId,
            turfName: turfName || 'My Turf',
            email: email || '',
            logo: null
          })
          if(storedCompleted !== 'true') setProfileCompleted(false)
        }
      }
    } catch (error) {
      console.error('Error fetching owner data:', error)
    }
  }

  const setupReminderLoop = () => {
    if(intervalRef.current) clearInterval(intervalRef.current)
    intervalRef.current = setInterval(() => {
      if(profileCompleted) return;
      const now = Date.now()
      if(now < snoozeUntilRef.current) return;
      setShowProfileReminder(true)
    }, 60000) // every 60 seconds
  }

  // Re-show banner automatically after snooze expires
  useEffect(() => {
    if(!profileCompleted && bannerSnoozedUntil > Date.now()) {
      const timeout = setTimeout(() => {
        // trigger re-render when snooze ends
        setBannerSnoozedUntil(0)
      }, bannerSnoozedUntil - Date.now())
      return () => clearTimeout(timeout)
    }
  }, [bannerSnoozedUntil, profileCompleted])

  const handleReminderCompleteNow = () => {
    setShowProfileReminder(false)
    // Type cast due to navigation param list union; OwnerDetails exists in stack
    navigation.navigate('OwnerDetails' as any)
  }

  const handleReminderClose = () => {
    setShowProfileReminder(false)
    snoozeUntilRef.current = Date.now() + 60000; // snooze 1 minute
  }

  const fetchTurfFeed = async () => {
    try {
      setFeedLoading(true)
      
      // Get all turf posts for the feed
      const response = await api.get(`/turf/feed`)
      
      if (response.data.success) {
        setFeed(response.data.posts || [])
      }
    } catch (error) {
      console.error('Error fetching turf feed:', error)
      setFeed([])
    } finally {
      setFeedLoading(false)
    }
  }

  const fetchUnreadCount = async () => {
    try {
      // For now, set to 0 as owner notifications endpoint may not exist
      setUnreadCount(0)
    } catch (error) {
      console.error('Error fetching unread count:', error)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    await Promise.all([
      fetchOwnerData(),
      fetchTurfFeed(),
      fetchUnreadCount(),
    ])
    setRefreshing(false)
  }

  const handleOwnerProfileClick = () => {
    navigation.navigate("TurfProfileView", { ownerId: currentOwnerId })
  }

  const handlePostUpload = () => {
    navigation.navigate("PostUpload", { ownerId: currentOwnerId })
  }

  const handleLogout = async () => {
    try {
      console.log('OwnerWelcomeScreen - Logging out owner...');
      await logout();
      
      // Force navigation to reset completely to the login flow
      navigation.reset({
        index: 0,
        routes: [{ name: "RoleSelect" }],
      });
      
      console.log('OwnerWelcomeScreen - Navigation reset to RoleSelect');
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const handleNotificationToggle = async () => {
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

  const renderTurfPost = ({ item }: { item: TurfPost }) => (
    <TouchableOpacity
      style={styles.postCard}
      onPress={() => navigation.navigate('PostFeed', { postId: item._id, ownerId: item.ownerId._id || item.ownerId })}
    >
      <View style={styles.postHeader}>
        <Image
          source={
            item.ownerId.logo
              ? { uri: resolveMediaUrl(item.ownerId.logo) }
              : require('../assets/default-logo.png')
          }
          style={styles.postOwnerLogo}
        />
        <View style={styles.postOwnerInfo}>
          <Text style={styles.postOwnerName}>{item.ownerId.turfName}</Text>
          <Text style={styles.postTime}>
            {new Date(item.createdAt).toLocaleDateString()}
          </Text>
        </View>
      </View>
      
      <Image source={{ uri: resolveMediaUrl(item.mediaUrl) }} style={styles.postImage} />
      
      <View style={styles.postFooter}>
        <Text style={styles.postCaption}>{item.caption}</Text>
        <Text style={styles.postLikes}>❤️ {item.likesCount} likes</Text>
      </View>
    </TouchableOpacity>
  )

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#fff" />
      {/* Incomplete Profile Banner */}
      {!profileCompleted && !showProfileReminder && Date.now() >= bannerSnoozedUntil && (
        <View style={styles.incompleteBanner}>
          <Text style={styles.incompleteBannerText}>Your owner profile isn't completed yet. Finish it now to unlock verification & full features.</Text>
          <View style={styles.incompleteBannerActions}>
            <TouchableOpacity onPress={() => navigation.navigate('OwnerDetails' as any)} style={styles.incompletePrimaryBtn}>
              <Text style={styles.incompletePrimaryText}>Complete Profile</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => { const until = Date.now() + 60000; snoozeUntilRef.current = until; setBannerSnoozedUntil(until); }} style={styles.incompleteSnoozeBtn}>
              <Text style={styles.incompleteSnoozeText}>Remind Later</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
      <Modal visible={showProfileReminder && !profileCompleted} transparent animationType="fade">
        <View style={styles.reminderOverlay}>
          <View style={styles.reminderCard}>
            <Text style={styles.reminderTitle}>Complete Your Profile</Text>
            <Text style={styles.reminderBody}>Your owner profile setup is still incomplete. Complete it now to unlock all features.</Text>
            <View style={styles.reminderActions}>
              <TouchableOpacity onPress={handleReminderClose} style={[styles.reminderBtn, styles.reminderSecondary]}>
                <Text style={styles.reminderSecondaryText}>Close</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleReminderCompleteNow} style={[styles.reminderBtn, styles.reminderPrimary]}>
                <Text style={styles.reminderPrimaryText}>Complete Now</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      
      {/* Header */}
      <View style={[styles.header, isDesktop && styles.desktopHeader]}>
        <View style={styles.headerLeft}>
          <Text style={[styles.appTitle, isDesktop && styles.desktopAppTitle]}>
            TurfOwner
          </Text>
        </View>
        
        <View style={styles.headerRight}>
          {/* Search Owners */}
          <TouchableOpacity 
            style={styles.headerIcon} 
            onPress={() => navigation.navigate('OwnerSearch')}
          >
            <Text style={styles.iconText}>🔍</Text>
          </TouchableOpacity>
          {/* Notifications */}
          <TouchableOpacity 
            style={styles.headerIcon} 
            onPress={handleNotificationToggle}
          >
            <Text style={styles.iconText}>🔔</Text>
            {unreadCount > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{unreadCount}</Text>
              </View>
            )}
          </TouchableOpacity>

          {/* Messages */}
          <TouchableOpacity 
            style={styles.headerIcon} 
            onPress={handleMessageToggle}
          >
            <Text style={styles.iconText}>💬</Text>
            {messageUnreadCount > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{messageUnreadCount}</Text>
              </View>
            )}
          </TouchableOpacity>

          {/* Logout */}
          <TouchableOpacity style={styles.headerIcon} onPress={handleLogout}>
            <Text style={styles.iconText}>🚪</Text>
          </TouchableOpacity>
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
          <OwnerChatListScreen />
        </View>
      )}

      <ScrollView 
        style={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
      >
        {/* Owner Profile Section */}
        <View style={[styles.profileSection, isDesktop && styles.desktopProfileSection]}>
          <TouchableOpacity onPress={handleOwnerProfileClick} style={styles.profileContainer}>
            {ownerData && ownerData.logo ? (
              <Image source={{ uri: resolveMediaUrl(ownerData.logo) }} style={styles.profileImage} />
            ) : (
              <View style={styles.defaultProfileImage}>
                <Text style={styles.defaultProfileText}>🏟️</Text>
              </View>
            )}
            <View style={styles.profileInfo}>
              <Text style={[styles.profileName, isDesktop && styles.desktopProfileName]}>
                {ownerData?.turfName || 'My Turf'}
              </Text>
              <Text style={[styles.profileSubtitle, isDesktop && styles.desktopProfileSubtitle]}>
                Turf Owner
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Quick Actions */}
        <View style={[styles.actionsGrid, isDesktop && styles.desktopActionsGrid]}>
          <TouchableOpacity
            style={[styles.actionCard, styles.primaryAction]}
            onPress={handleOwnerProfileClick}
          >
            <Text style={styles.actionIcon}>🏟️</Text>
            <Text style={styles.actionTitle}>My Turf</Text>
            <Text style={styles.actionSubtitle}>Manage turf profile</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionCard, styles.secondaryAction]}
            onPress={handlePostUpload}
          >
            <Text style={styles.actionIcon}>📸</Text>
            <Text style={styles.actionTitle}>Add Post</Text>
            <Text style={styles.actionSubtitle}>Share turf updates</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionCard, styles.tertiaryAction]}
            onPress={() => navigation.navigate('CreateSlots')}
          >
            <Text style={styles.actionIcon}>🕒</Text>
            <Text style={styles.actionTitle}>Create Slots</Text>
            <Text style={styles.actionSubtitle}>Generate booking slots</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionCard, styles.highlightAction]}
            onPress={() => navigation.navigate('SlotDashboard')}
          >
            <Text style={styles.actionIcon}>📊</Text>
            <Text style={styles.actionTitle}>Slot Dashboard</Text>
            <Text style={styles.actionSubtitle}>View pricing & availability</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionCard, styles.primaryAction]}
            onPress={() => navigation.navigate('OwnerSlots')}
          >
            <Text style={styles.actionIcon}>📋</Text>
            <Text style={styles.actionTitle}>Manage Slots</Text>
            <Text style={styles.actionSubtitle}>View & update slots</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionCard, styles.tertiaryAction]}
            onPress={() => navigation.navigate('ManageSports')}
          >
            <Text style={styles.actionIcon}>⚽</Text>
            <Text style={styles.actionTitle}>Manage Sports</Text>
            <Text style={styles.actionSubtitle}>Configure sports offerings</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionCard, styles.secondaryAction]}
            onPress={() => navigation.navigate('BookingPolicy')}
          >
            <Text style={styles.actionIcon}>📜</Text>
            <Text style={styles.actionTitle}>Booking Rules</Text>
            <Text style={styles.actionSubtitle}>Set policies & blackouts</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionCard, styles.quaternaryAction]}
            onPress={handleMessageToggle}
          >
            <Text style={styles.actionIcon}>💬</Text>
            <Text style={styles.actionTitle}>Messages</Text>
            <Text style={styles.actionSubtitle}>Chat with users</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionCard, styles.secondaryAction]}
            onPress={() => navigation.navigate('FollowersFollowing', { 
              ownerId: currentOwnerId, 
              profileName: ownerData?.turfName || 'My Turf',
              initialTab: 'followers' 
            })}
          >
            <Text style={styles.actionIcon}>👥</Text>
            <Text style={styles.actionTitle}>Followers</Text>
            <Text style={styles.actionSubtitle}>View followers</Text>
          </TouchableOpacity>
        </View>

        {/* Turf Feed */}
        <View style={styles.feedSection}>
          <Text style={styles.sectionTitle}>Turf Community Feed</Text>
          {feedLoading ? (
            <View style={styles.loadingContainer}>
              <Text>Loading turf posts...</Text>
            </View>
          ) : feed.length > 0 ? (
            <FlatList
              data={feed}
              renderItem={renderTurfPost}
              keyExtractor={(item) => item._id}
              scrollEnabled={false}
              showsVerticalScrollIndicator={false}
            />
          ) : (
            <View style={styles.emptyFeedContainer}>
              <Text style={styles.emptyFeedText}>No turf posts available</Text>
              <TouchableOpacity style={styles.uploadButton} onPress={handlePostUpload}>
                <Text style={styles.uploadButtonText}>Create First Post</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>
      
      {/* Bottom Logout Button */}
      <View style={styles.bottomContainer}>
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Text style={styles.logoutButtonText}>🚪 Logout</Text>
        </TouchableOpacity>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8f9fa",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#e9ecef",
  },
  desktopHeader: {
    paddingHorizontal: 40,
    paddingVertical: 20,
  },
  headerLeft: {
    flex: 1,
  },
  appTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#2c3e50",
  },
  desktopAppTitle: {
    fontSize: 28,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 15,
  },
  headerIcon: {
    position: "relative",
    padding: 8,
  },
  iconText: {
    fontSize: 20,
  },
  badge: {
    position: "absolute",
    top: 2,
    right: 2,
    backgroundColor: "#e74c3c",
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  badgeText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "bold",
  },
  content: {
    flex: 1,
  },
  profileSection: {
    backgroundColor: "#fff",
    marginHorizontal: 20,
    marginTop: 20,
    borderRadius: 12,
    padding: 20,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  desktopProfileSection: {
    marginHorizontal: 40,
    marginTop: 30,
    padding: 30,
  },
  profileContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  profileImage: {
    width: 60,
    height: 60,
    borderRadius: 30,
  },
  defaultProfileImage: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#e9ecef",
    justifyContent: "center",
    alignItems: "center",
  },
  defaultProfileText: {
    fontSize: 24,
  },
  profileInfo: {
    marginLeft: 15,
    flex: 1,
  },
  profileName: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#2c3e50",
  },
  desktopProfileName: {
    fontSize: 22,
  },
  profileSubtitle: {
    fontSize: 14,
    color: "#6c757d",
    marginTop: 4,
  },
  desktopProfileSubtitle: {
    fontSize: 16,
  },
  actionsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 20,
    marginTop: 20,
    gap: 15,
  },
  desktopActionsGrid: {
    paddingHorizontal: 40,
    marginTop: 30,
    gap: 20,
  },
  actionCard: {
    flex: 1,
    minWidth: isDesktop ? 200 : isTablet ? 150 : 120,
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 20,
    alignItems: "center",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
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
    borderLeftColor: "#f39c12",
  },
  quaternaryAction: {
    borderLeftWidth: 4,
    borderLeftColor: "#27ae60",
  },
  highlightAction: {
    borderLeftWidth: 4,
    borderLeftColor: "#9b59b6",
  },
  actionIcon: {
    fontSize: 30,
    marginBottom: 10,
  },
  actionTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#2c3e50",
    marginBottom: 5,
    textAlign: "center",
  },
  actionSubtitle: {
    fontSize: 12,
    color: "#6c757d",
    textAlign: "center",
  },
  feedSection: {
    marginTop: 30,
    paddingHorizontal: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#2c3e50",
    marginBottom: 15,
  },
  loadingContainer: {
    padding: 20,
    alignItems: "center",
  },
  emptyFeedContainer: {
    padding: 40,
    alignItems: "center",
  },
  emptyFeedText: {
    fontSize: 16,
    color: "#6c757d",
    marginBottom: 20,
  },
  uploadButton: {
    backgroundColor: "#3498db",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  uploadButtonText: {
    color: "#fff",
    fontWeight: "bold",
  },
  postCard: {
    backgroundColor: "#fff",
    borderRadius: 12,
    marginBottom: 15,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  postHeader: {
    flexDirection: "row",
    alignItems: "center",
    padding: 15,
  },
  postOwnerLogo: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  postOwnerInfo: {
    marginLeft: 10,
    flex: 1,
  },
  postOwnerName: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#2c3e50",
  },
  postTime: {
    fontSize: 12,
    color: "#6c757d",
  },
  postImage: {
    width: "100%",
    height: 200,
  },
  postFooter: {
    padding: 15,
  },
  postCaption: {
    fontSize: 14,
    color: "#2c3e50",
    marginBottom: 8,
  },
  postLikes: {
    fontSize: 12,
    color: "#6c757d",
  },
  notificationsPanel: {
    position: "absolute",
    top: 70,
    right: 20,
    left: 20,
    backgroundColor: "#fff",
    borderRadius: 12,
    elevation: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    zIndex: 1000,
    maxHeight: "70%",
  },
  notificationsHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#e9ecef",
  },
  notificationsTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#2c3e50",
  },
  closeButton: {
    fontSize: 18,
    color: "#6c757d",
    padding: 5,
  },
  bottomContainer: {
    backgroundColor: "#fff",
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderTopWidth: 1,
    borderTopColor: "#e9ecef",
  },
  logoutButton: {
    backgroundColor: "#e74c3c",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  logoutButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  reminderOverlay:{
    flex:1,
    backgroundColor:'rgba(0,0,0,0.45)',
    justifyContent:'center',
    alignItems:'center'
  },
  reminderCard:{
    width:'85%',
    backgroundColor:'#fff',
    borderRadius:14,
    padding:20,
    shadowColor:'#000',
    shadowOpacity:0.2,
    shadowRadius:10,
    elevation:6
  },
  reminderTitle:{ fontSize:18, fontWeight:'700', marginBottom:8, color:'#1f2d3d' },
  reminderBody:{ fontSize:14, color:'#475569', marginBottom:16, lineHeight:19 },
  reminderActions:{ flexDirection:'row', justifyContent:'flex-end' },
  reminderBtn:{ paddingVertical:10, paddingHorizontal:16, borderRadius:8, marginLeft:12 },
  reminderSecondary:{ backgroundColor:'#e2e8f0' },
  reminderPrimary:{ backgroundColor:'#007AFF' },
  reminderSecondaryText:{ color:'#334155', fontWeight:'600' },
  reminderPrimaryText:{ color:'#fff', fontWeight:'700' },
  // Incomplete profile banner styles
  incompleteBanner:{
    backgroundColor:'#fff4e5',
    borderBottomWidth:1,
    borderBottomColor:'#f1d3a8',
    paddingVertical:12,
    paddingHorizontal:16
  },
  incompleteBannerText:{
    color:'#8a5a15',
    fontSize:14,
    lineHeight:18,
    marginBottom:8,
    fontWeight:'600'
  },
  incompleteBannerActions:{
    flexDirection:'row',
    alignItems:'center'
  },
  incompletePrimaryBtn:{
    backgroundColor:'#f39c12',
    paddingVertical:8,
    paddingHorizontal:14,
    borderRadius:20,
    marginRight:10
  },
  incompletePrimaryText:{
    color:'#fff',
    fontWeight:'700',
    fontSize:13
  },
  incompleteSnoozeBtn:{
    backgroundColor:'#ffe2bd',
    paddingVertical:8,
    paddingHorizontal:14,
    borderRadius:20
  },
  incompleteSnoozeText:{
    color:'#a06213',
    fontWeight:'600',
    fontSize:13
  },
})

export default OwnerWelcomeScreen
