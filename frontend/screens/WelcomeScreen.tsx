"use client"

import React, { useEffect, useState } from "react"
import { View, Text, StyleSheet, TouchableOpacity, Image, Dimensions, StatusBar, ScrollView, FlatList, ActivityIndicator, Alert, TextInput, Platform } from "react-native"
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
  // Community state (users only)
  const [myCommunity, setMyCommunity] = useState<any>(null)
  const [communityLoading, setCommunityLoading] = useState(false)
  const [manageOpen, setManageOpen] = useState(false)
  const [roleActionUserId, setRoleActionUserId] = useState<string | null>(null)
  const [deletingCommunity, setDeletingCommunity] = useState(false)
  const [leavingCommunity, setLeavingCommunity] = useState(false)
  const [loadingManageData, setLoadingManageData] = useState(false)
  const [manageCommunityData, setManageCommunityData] = useState<any>(null)
  const [renaming, setRenaming] = useState(false)
  const [newName, setNewName] = useState('')
  const [inviting, setInviting] = useState(false)
  const [inviteUserId, setInviteUserId] = useState('')
  // New UI state for enhanced community interactions
  const [showInvitePanel, setShowInvitePanel] = useState(false)
  const [inviteLoading, setInviteLoading] = useState(false)
  const [inviteCandidates, setInviteCandidates] = useState<any[]>([])
  const [showMembersPanel, setShowMembersPanel] = useState(false)
  const [managingMemberId, setManagingMemberId] = useState<string|null>(null)
  const [memberSearch, setMemberSearch] = useState('') // search text for members panel
  // Removed View Users feature (per request)

  const fetchProfileData = async () => {
    try {
      const token = await AsyncStorage.getItem('authToken')
      const localUsername = await AsyncStorage.getItem('username')
      const localPhoto = await AsyncStorage.getItem('profilePhoto')
      const localBio = await AsyncStorage.getItem('bio')
      let serverUser: any = null
      if (token && token !== 'null') {
        try {
          const res = await axios.get(`${API_BASE_URL}/user/profile`, { headers: { Authorization: `Bearer ${token}` } })
          if (res.data.success) serverUser = res.data.user
        } catch (e:any) { console.log('Fetch profile server fail', e.response?.data?.error||e.message) }
      }
      const profilePhotoResolved = serverUser?.profilePhoto
        ? (serverUser.profilePhoto.startsWith('http') ? serverUser.profilePhoto : `${API_BASE_URL}${serverUser.profilePhoto}`)
        : (localPhoto || '')
      setProfileData({
        userId: serverUser?.userId, // ensure userId present for role resolution
        username: serverUser?.username || localUsername || 'User',
        profilePhoto: profilePhotoResolved,
        bio: serverUser?.bio ?? localBio ?? ''
      })
    } catch (e) {
      console.log('fetchProfileData error', e)
    }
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
  fetchMyCommunity()
  }, [])

  useFocusEffect(
    React.useCallback(() => {
      fetchProfileData()
      fetchFeed()
      fetchUnreadCount()
      fetchMessageUnreadCount()
  fetchMyCommunity()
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

  const fetchMyCommunity = async () => {
    try {
      setCommunityLoading(true)
      const token = await AsyncStorage.getItem('authToken')
      if (!token || token==='null') return
      const res = await axios.get(`${API_BASE_URL}/community/mine`, { headers: { Authorization: `Bearer ${token}` } })
      if (res.data.success) setMyCommunity(res.data.community)
    } catch (e) {
      console.log('WelcomeScreen community load error', e)
    } finally {
      setCommunityLoading(false)
    }
  }

  const loadManageCommunity = async () => {
    if (!myCommunity) return
    try {
      setLoadingManageData(true)
      const token = await AsyncStorage.getItem('authToken')
      if (!token) return
      // For head we fetch full manage view; for others we reuse /community/mine which already has members populated
      if (isHead()) {
        const res = await axios.get(`${API_BASE_URL}/community/manage/mine`, { headers: { Authorization: `Bearer ${token}` } })
        if (res.data.success) setManageCommunityData(res.data.community)
      } else {
        // ensure we have latest myCommunity
        await fetchMyCommunity()
        setManageCommunityData(myCommunity)
      }
    } catch (e) { console.log('manage load fail', e) } finally { setLoadingManageData(false) }
  }

  const deleteCommunity = async () => {
    if (!myCommunity) return
    const proceed = Platform.OS === 'web' ? window.confirm('Delete arena permanently?') : null
    if (Platform.OS === 'web') {
      if (!proceed) return
      try {
        setDeletingCommunity(true)
        const token = await AsyncStorage.getItem('authToken')
        await axios.delete(`${API_BASE_URL}/community/${myCommunity.communityId}`, { headers: { Authorization: `Bearer ${token}` } })
        console.log('Arena deleted')
        setMyCommunity(null)
        setManageCommunityData(null)
        setManageOpen(false)
      } catch (e:any) { console.log('delete fail', e.response?.data?.error || e.message) } finally { setDeletingCommunity(false) }
      return
    }
    Alert.alert('Delete Arena','Are you sure? This cannot be undone.',[
      { text:'Cancel', style:'cancel' },
      { text:'Delete', style:'destructive', onPress: async () => {
        try {
          setDeletingCommunity(true)
          const token = await AsyncStorage.getItem('authToken')
          await axios.delete(`${API_BASE_URL}/community/${myCommunity.communityId}`, { headers: { Authorization: `Bearer ${token}` } })
          console.log('Arena deleted')
          setMyCommunity(null)
          setManageCommunityData(null)
          setManageOpen(false)
        } catch (e:any) { console.log('delete fail', e.response?.data?.error || e.message) } finally { setDeletingCommunity(false) }
      }}
    ])
  }

  const leaveCommunity = async () => {
    try {
      if (Platform.OS === 'web') {
        if (!window.confirm('Leave this arena?')) return
        setLeavingCommunity(true)
        try {
          const token = await AsyncStorage.getItem('authToken')
          await axios.post(`${API_BASE_URL}/community/leave`, {}, { headers: { Authorization: `Bearer ${token}` } })
          console.log('Left arena')
          await fetchMyCommunity()
          setManageOpen(false)
        } catch (e:any) { console.log('leave fail', e.response?.data?.error||e.message) } finally { setLeavingCommunity(false) }
        return
      }
      Alert.alert('Leave Arena','Leave this arena?',[
        { text:'Cancel', style:'cancel' },
        { text:'Leave', style:'destructive', onPress: async () => {
          setLeavingCommunity(true)
          try {
            const token = await AsyncStorage.getItem('authToken')
            await axios.post(`${API_BASE_URL}/community/leave`, {}, { headers: { Authorization: `Bearer ${token}` } })
            console.log('Left arena')
            await fetchMyCommunity()
            setManageOpen(false)
          } catch (e:any) { console.log('leave fail', e.response?.data?.error||e.message) } finally { setLeavingCommunity(false) }
        }}
      ])
    } catch {}
  }

  const changeRole = async (targetUserId:string, role:'subadmin'|'member') => {
    if (!myCommunity) return
    const actionLabel = role==='subadmin' ? 'Promote to Subadmin' : 'Demote to Member'
    const proceedWeb = Platform.OS === 'web' ? window.confirm(`${actionLabel}?`) : null
    const doAction = async () => {
      try {
        setRoleActionUserId(targetUserId)
        const token = await AsyncStorage.getItem('authToken')
        await axios.post(`${API_BASE_URL}/community/${myCommunity.communityId}/role`, { targetUserId, role }, { headers: { Authorization: `Bearer ${token}` } })
        console.log('Role updated')
        await loadManageCommunity()
        await fetchMyCommunity()
      } catch (e:any) { console.log('role change fail', e.response?.data?.error||e.message) } finally { setRoleActionUserId(null) }
    }
    if (Platform.OS === 'web') { if (proceedWeb) await doAction(); return }
    Alert.alert(actionLabel, `Are you sure you want to ${actionLabel.toLowerCase()}?`, [
      { text:'Cancel', style:'cancel' },
      { text:'Yes', onPress: () => { doAction() } }
    ])
  }

  const removeMember = async (targetUserId:string) => {
    if (!myCommunity) return
    const doRemove = async () => {
      try {
        const token = await AsyncStorage.getItem('authToken')
        await axios.post(`${API_BASE_URL}/community/${myCommunity.communityId}/remove-member`, { targetUserId }, { headers: { Authorization: `Bearer ${token}` } })
        console.log('Member removed')
        await loadManageCommunity()
        await fetchMyCommunity()
      } catch (e:any) { console.log('remove fail', e.response?.data?.error||e.message) }
    }
    if (Platform.OS === 'web') { if (window.confirm('Remove this member?')) await doRemove(); return }
    Alert.alert('Remove Member','Remove this member from the arena?',[
      { text:'Cancel', style:'cancel' },
      { text:'Remove', style:'destructive', onPress: () => { doRemove() } }
    ])
  }
  const renameCommunity = async () => {
    if (!myCommunity || !newName.trim()) return
    try {
      setRenaming(true)
      const token = await AsyncStorage.getItem('authToken')
      await axios.patch(`${API_BASE_URL}/community/${myCommunity.communityId}/rename`, { name: newName.trim() }, { headers: { Authorization: `Bearer ${token}` } })
  console.log('Arena renamed')
      setNewName('')
      await fetchMyCommunity()
      await loadManageCommunity()
    } catch (e:any) { console.log('rename fail', e.response?.data?.error||e.message) } finally { setRenaming(false) }
  }

  const inviteUser = async () => {
    if (!myCommunity || !inviteUserId.trim()) return
    try {
      setInviting(true)
      const token = await AsyncStorage.getItem('authToken')
      await axios.post(`${API_BASE_URL}/community/${myCommunity.communityId}/invite`, { targetUserId: inviteUserId.trim() }, { headers: { Authorization: `Bearer ${token}` } })
      setInviteUserId('')
    } catch (e:any) { console.log('invite fail', e.response?.data?.error||e.message) } finally { setInviting(false) }
  }

  // Fetch connection-based invite candidates (my connections, connectors, turfmates)
  const loadInviteCandidates = async () => {
    if (!profileData?.userId) return
    try {
      setInviteLoading(true)
      const token = await AsyncStorage.getItem('authToken')
      if (!token) return
      const res = await axios.get(`${API_BASE_URL}/user/connections/${profileData.userId}`, { headers: { Authorization: `Bearer ${token}` } })
      if (res.data.success !== false) {
        const { myConnections = [], connectors = [], turfmates = [] } = res.data
        // Merge and dedupe by userId
        const map: Record<string, any> = {}
        ;[...myConnections, ...connectors, ...turfmates].forEach((u:any)=> { if (u?.userId) map[u.userId]=u })
        // Exclude users already members
        const memberIds = new Set((myCommunity?.members||[]).map((m:any)=> m.user?.userId))
        const candidates = Object.values(map).filter((u:any)=> !memberIds.has(u.userId) && u.userId !== profileData.userId)
        setInviteCandidates(candidates as any[])
      }
    } catch(e:any) { console.log('loadInviteCandidates fail', e.response?.data?.error||e.message) } finally { setInviteLoading(false) }
  }

  const openInvitePanel = async () => {
    if (!showInvitePanel) await loadInviteCandidates()
    setShowInvitePanel(prev=>!prev)
    setShowMembersPanel(false)
  // setShowUsersPanel removed
  }

  const sendInvite = async (targetUserId:string) => {
    if (!myCommunity) return
    try {
      setInviting(true)
      const token = await AsyncStorage.getItem('authToken')
      await axios.post(`${API_BASE_URL}/community/${myCommunity.communityId}/invite`, { targetUserId }, { headers: { Authorization: `Bearer ${token}` } })
      // Remove invited from list
      setInviteCandidates(prev=> prev.filter(u=> u.userId !== targetUserId))
    } catch(e:any) { console.log('invite fail', e.response?.data?.error||e.message) } finally { setInviting(false) }
  }

  const toggleMembersPanel = async () => {
    setShowMembersPanel(prev=>!prev)
    setShowInvitePanel(false)
  // setShowUsersPanel removed
    setManagingMemberId(null)
    if (!showMembersPanel) await loadManageCommunity()
  }

  // Removed toggleUsersPanel (View Users feature)

  const myRole = () => {
    if (!myCommunity) return undefined
    // Prefer userId match
    const byId = myCommunity.members?.find((m:any)=> profileData?.userId && m.user?.userId === profileData.userId)
    if (byId) return byId.role
    // Fallback by username if userId missing
    const byName = myCommunity.members?.find((m:any)=> m.user?.username === profileData?.username)
    return byName?.role
  }
  const isHead = () => myRole()==='head'
  const isSubadmin = () => myRole()==='subadmin'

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
            {/* Community quick panel trigger (users only) */}
            <TouchableOpacity
              style={[styles.notificationButton, myCommunity ? styles.communityBadge : null]}
              onPress={async () => {
                if (!myCommunity) return
                if (!manageOpen) await loadManageCommunity()
                setManageOpen(prev=>!prev)
              }}
              disabled={!myCommunity}
            >
              <Text style={styles.notificationIcon}>
                {communityLoading ? '⏳' : myCommunity ? (isHead() ? '👑' : isSubadmin() ? '🛡️' : '👥') : '🏟️'}
              </Text>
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

      {/* Community Manage Panel */}
  {manageOpen && myCommunity && (
        <View style={styles.notificationsPanel}>
          <View style={styles.notificationsHeader}>
            <Text style={styles.notificationsTitle}>Arena: {myCommunity.name}</Text>
            <TouchableOpacity onPress={()=> setManageOpen(false)}><Text style={styles.closeButton}>✕</Text></TouchableOpacity>
          </View>
          <Text style={styles.communityRoleLine}>Your Role: {myRole()}</Text>
          {isHead() && (
            <View style={styles.communityActionsRow}>
              <TouchableOpacity style={[styles.commActionBtn, styles.deleteCommBtn, deletingCommunity && {opacity:0.6}]} disabled={deletingCommunity} onPress={deleteCommunity}>
                <Text style={styles.commActionText}>{deletingCommunity? 'Deleting...' : 'Delete'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.commActionBtn, styles.manageCommBtn, renaming && {opacity:0.6}]} disabled={renaming} onPress={renameCommunity}>
                <Text style={styles.commActionText}>{renaming? 'Renaming...' : 'Rename'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.commActionBtn, styles.manageCommBtn]} onPress={openInvitePanel}>
                <Text style={styles.commActionText}>Invite</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.commActionBtn, styles.manageCommBtn]} onPress={toggleMembersPanel}>
                <Text style={styles.commActionText}>View Members</Text>
              </TouchableOpacity>
              {/* View Users removed */}
            </View>
          )}
          {isHead() && (
            <View style={{ flexDirection:'row', marginBottom:10 }}>
              <TextInput
                style={styles.inputSmall}
                placeholder='New arena name'
                value={newName}
                onChangeText={setNewName}
              />
            </View>
          )}
          {/* Subadmin quick access to Invite / Members */}
          {isSubadmin() && (
            <View style={[styles.communityActionsRow,{flexWrap:'wrap'}]}>
              <TouchableOpacity style={[styles.commActionBtn, styles.manageCommBtn]} onPress={openInvitePanel}>
                <Text style={styles.commActionText}>Invite</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.commActionBtn, styles.manageCommBtn]} onPress={toggleMembersPanel}>
                <Text style={styles.commActionText}>View Members</Text>
              </TouchableOpacity>
              {/* View Users removed */}
            </View>
          )}
          {['subadmin','member'].includes(myRole()) && (
            <TouchableOpacity style={[styles.commActionBtn, styles.leaveCommBtn, leavingCommunity && {opacity:0.6}]} disabled={leavingCommunity} onPress={leaveCommunity}>
              <Text style={styles.commActionText}>{leavingCommunity? 'Leaving...' : 'Leave Arena'}</Text>
            </TouchableOpacity>
          )}
          {/* Invite Panel */}
          {showInvitePanel && (
            <View style={styles.inlinePanel}>
              <View style={styles.inlinePanelHeader}>
                <Text style={styles.inlinePanelTitle}>Invite Players</Text>
                <TouchableOpacity onPress={()=> setShowInvitePanel(false)}><Text style={styles.closeButton}>✕</Text></TouchableOpacity>
              </View>
              {inviteLoading ? <ActivityIndicator size="small" color="#1976d2" /> : inviteCandidates.length===0 ? (
                <Text style={styles.emptyText}>No players available to invite</Text>
              ) : inviteCandidates.map(u=>(
                <View key={u.userId} style={styles.inviteRow}>
                  <Text style={styles.inviteName}>{u.username}</Text>
                  <TouchableOpacity style={[styles.roleBtn, inviting && {opacity:0.5}]} disabled={inviting} onPress={()=> sendInvite(u.userId)}>
                    <Text style={styles.roleBtnText}>Invite</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
          {/* Members Panel (on demand) */}
          {showMembersPanel && (manageCommunityData || myCommunity) && myCommunity.members && (
            <View style={styles.inlinePanel}>
              <View style={styles.inlinePanelHeader}>
                <Text style={styles.inlinePanelTitle}>Members</Text>
                <TouchableOpacity onPress={()=> setShowMembersPanel(false)}><Text style={styles.closeButton}>✕</Text></TouchableOpacity>
              </View>
              <TextInput
                placeholder='Search members...'
                value={memberSearch}
                onChangeText={setMemberSearch}
                style={[styles.inputSmall,{marginRight:0, marginBottom:6}]}
              />
              {( (isHead() && manageCommunityData?.members) ? manageCommunityData.members : myCommunity.members)
                .filter((m:any)=> m.user?.userId !== profileData?.userId)
                .filter((m:any)=> !memberSearch.trim() || m.user?.username?.toLowerCase().includes(memberSearch.trim().toLowerCase()))
                .map((m:any)=>(
                  <View key={m.user.userId} style={styles.memberRow}>
                    <TouchableOpacity style={{flex:1}} onPress={()=> navigation.navigate('UserProfile',{ userId:m.user.userId, username:m.user.username })}>
                      <Text style={styles.memberName}>{m.user.username}</Text>
                    </TouchableOpacity>
                    <Text style={styles.memberRole}>{m.role}</Text>
                    { (isHead() || (isSubadmin() && m.role==='member')) && (
                      <TouchableOpacity style={[styles.roleBtn, {backgroundColor:'#1976d2'}]} onPress={()=> setManagingMemberId(prev=> prev===m.user.userId? null : m.user.userId)}>
                        <Text style={styles.roleBtnText}>{managingMemberId===m.user.userId? 'Close' : 'Manage'}</Text>
                      </TouchableOpacity>
                    )}
                    {managingMemberId===m.user.userId && (
                      <View style={styles.manageInlineActions}>
                        {isHead() && (
                          <TouchableOpacity
                            style={[styles.roleBtn, roleActionUserId===m.user.userId && {opacity:0.5}, {marginTop:6}]}
                            disabled={roleActionUserId===m.user.userId}
                            onPress={()=> changeRole(m.user.userId, m.role==='subadmin'? 'member':'subadmin')}
                          >
                            <Text style={styles.roleBtnText}>{m.role==='subadmin'? 'Demote to Member':'Promote to Subadmin'}</Text>
                          </TouchableOpacity>
                        )}
                        { (isHead() || (isSubadmin() && m.role==='member')) && (
                          <TouchableOpacity style={[styles.roleBtn, { backgroundColor:'#e53935', marginTop:6 }]} onPress={()=> removeMember(m.user.userId)}>
                            <Text style={styles.roleBtnText}>Remove</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    )}
                  </View>
                ))}
            </View>
          )}
          {/* View Users Panel removed */}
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
  communityBadge: {
    borderWidth: 2,
    borderColor: '#3498db'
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
  communityRoleLine: {
    fontSize: 13,
    color: '#333',
    marginBottom: 10
  },
  communityActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10
  },
  commActionBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignItems: 'center'
  },
  deleteCommBtn: { backgroundColor: '#c62828' },
  manageCommBtn: { backgroundColor: '#1976d2' },
  leaveCommBtn: { backgroundColor: '#ff9800', marginBottom: 10 },
  commActionText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  membersList: { marginTop: 8, borderTopWidth:1, borderTopColor:'#eee', paddingTop:8 },
  memberRow: { flexDirection:'row', alignItems:'center', paddingVertical:6, borderBottomWidth:1, borderBottomColor:'#f3f3f3' },
  memberName: { flex:1, fontSize:13, fontWeight:'500' },
  memberRole: { marginRight:10, fontSize:12, color:'#555', textTransform:'capitalize' },
  roleBtn: { backgroundColor:'#3498db', paddingVertical:6, paddingHorizontal:10, borderRadius:6 },
  roleBtnText: { color:'#fff', fontSize:12, fontWeight:'600' },
  inputSmall: {
    flex:1,
    borderWidth:1,
    borderColor:'#ccc',
    borderRadius:8,
    paddingHorizontal:10,
    marginRight:8,
    backgroundColor:'#fff',
    height:40
  },
  // New inline panel styles (Invite, Members, Users)
  inlinePanel: {
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#eee',
    paddingTop: 10,
  },
  inlinePanelHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  inlinePanelTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#2c3e50'
  },
  emptyText: {
    fontSize: 12,
    color: '#777',
    paddingVertical: 6
  },
  inviteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f3f3'
  },
  inviteName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500'
  },
  manageInlineActions: {
    flex: 1,
    marginLeft: 8,
    flexDirection: 'column'
  },
})

export default SafeWelcomeScreen
