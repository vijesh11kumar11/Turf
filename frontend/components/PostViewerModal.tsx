"use client"

import type React from "react"
import { useState, useRef, useEffect } from "react"
import { Modal, View, Text, Image, StyleSheet, TouchableOpacity, ScrollView, Dimensions, StatusBar, FlatList } from "react-native"
import { LinearGradient } from "expo-linear-gradient"
import { API_BASE_URL } from "../config/env"

const { width, height } = Dimensions.get("window")

interface Post {
  _id: string
  imageUrl: string
  caption: string
  likesCount?: number
  createdAt: string
  username?: string
}

interface PostViewerModalProps {
  visible: boolean
  posts: Post[]
  initialIndex: number
  onClose: () => void
}

const PostViewerModal: React.FC<PostViewerModalProps> = ({ visible, posts, initialIndex, onClose }) => {
  const [currentIndex, setCurrentIndex] = useState(initialIndex)
  const flatListRef = useRef<FlatList>(null)

  useEffect(() => {
    setCurrentIndex(initialIndex)
  }, [initialIndex])

  useEffect(() => {
    if (visible && flatListRef.current) {
      setTimeout(() => {
        flatListRef.current?.scrollToIndex({ index: initialIndex, animated: false })
      }, 100)
    }
  }, [visible, initialIndex])

  const handleScroll = (event: any) => {
    // For continuous scroll, we don't need to track specific indices
    // Just let the user scroll freely through the feed
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    const now = new Date()
    const diffTime = Math.abs(now.getTime() - date.getTime())
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))

    if (diffDays === 1) return "1 day ago"
    if (diffDays < 7) return `${diffDays} days ago`
    if (diffDays < 30) return `${Math.ceil(diffDays / 7)} weeks ago`
    return `${Math.ceil(diffDays / 30)} months ago`
  }

  const renderPost = ({ item, index }: { item: Post; index: number }) => (
    <View style={styles.postContainer}>
      {/* User Info Header */}
      <View style={styles.postHeader}>
        <View style={styles.userInfo}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{item.username?.[0]?.toUpperCase() || "U"}</Text>
          </View>
          <View style={styles.userDetails}>
            <Text style={styles.postUsername}>{item.username || "User"}</Text>
            <Text style={styles.postTimestamp}>{formatDate(item.createdAt)}</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.moreButton}>
          <Text style={styles.moreText}>⋯</Text>
        </TouchableOpacity>
      </View>

      {/* Image */}
      <View style={styles.imageContainer}>
        <Image source={{ uri: `${API_BASE_URL}${item.imageUrl}` }} style={styles.postImage} />
      </View>

      {/* Actions Row */}
      <View style={styles.actionsRow}>
        <View style={styles.leftActions}>
          <TouchableOpacity style={styles.actionButton}>
            <Text style={styles.actionIcon}>♥</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionButton}>
            <Text style={styles.actionIcon}>�</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionButton}>
            <Text style={styles.actionIcon}>📤</Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity style={styles.actionButton}>
          <Text style={styles.actionIcon}>🔖</Text>
        </TouchableOpacity>
      </View>

      {/* Likes Count */}
      <View style={styles.likesContainer}>
        <Text style={styles.likesText}>{item.likesCount || 0} likes</Text>
      </View>

      {/* Caption */}
      <View style={styles.captionContainer}>
        <Text style={styles.captionUsername}>{item.username || "User"}</Text>
        <Text style={styles.captionText}> {item.caption}</Text>
      </View>

      {/* Comments Preview */}
      <TouchableOpacity style={styles.commentsPreview}>
        <Text style={styles.commentsPreviewText}>View all comments</Text>
      </TouchableOpacity>
    </View>
  )

  if (!visible || posts.length === 0) return null

  const currentPost = posts[currentIndex]

  return (
    <Modal 
      visible={visible} 
      animationType="fade" 
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <StatusBar barStyle="light-content" backgroundColor="rgba(0,0,0,1)" />
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerInfo}>
            <Text style={styles.headerTitle}>Posts</Text>
          </View>
        </View>

        {/* Posts Feed */}
        <FlatList
          ref={flatListRef}
          data={posts}
          renderItem={renderPost}
          keyExtractor={(item) => item._id}
          showsVerticalScrollIndicator={false}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          style={styles.flatListContainer}
          initialScrollIndex={initialIndex}
          getItemLayout={(data, index) => ({
            length: 600, // Approximate height per post
            offset: 600 * index,
            index,
          })}
        />
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000000",
  },
  gradient: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingTop: 50,
    paddingBottom: 16,
    backgroundColor: "#000000",
  },
  headerInfo: {
    flex: 1,
    alignItems: "center",
  },
  headerTitle: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "bold",
  },
  username: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "bold",
  },
  timestamp: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 12,
    marginTop: 2,
  },
  headerRight: {
    width: 40,
    alignItems: "center",
  },
  postCounter: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 12,
  },
  flatListContainer: {
    flex: 1,
  },
  postContainer: {
    backgroundColor: "#000000",
    marginBottom: 24,
  },
  postHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  userInfo: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#3498db",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  avatarText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "bold",
  },
  userDetails: {
    flex: 1,
  },
  postUsername: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "bold",
  },
  postTimestamp: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 12,
    marginTop: 2,
  },
  moreButton: {
    padding: 8,
  },
  moreText: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "bold",
  },
  contentContainer: {
    flex: 1,
  },
  imageContainer: {
    width: width,
    height: width,
  },
  postImage: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },
  overlayContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(0,0,0,0.3)",
    paddingBottom: 40,
  },
  prevButton: {
    position: "absolute",
    left: 16,
    top: "50%",
    marginTop: -25,
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  nextButton: {
    position: "absolute",
    right: 16,
    top: "50%",
    marginTop: -25,
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  navButtonText: {
    color: "#ffffff",
    fontSize: 24,
    fontWeight: "bold",
  },
  detailsContainer: {
    padding: 16,
  },
  actionsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  leftActions: {
    flexDirection: "row",
    gap: 16,
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  actionIcon: {
    fontSize: 24,
    color: "#ffffff",
  },
  actionText: {
    color: "#ffffff",
    fontSize: 14,
  },
  likesContainer: {
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  likesText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "bold",
  },
  captionContainer: {
    paddingHorizontal: 16,
    paddingVertical: 4,
    flexDirection: "row",
    flexWrap: "wrap",
  },
  captionUsername: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "bold",
  },
  captionText: {
    color: "rgba(255,255,255,0.9)",
    fontSize: 14,
    lineHeight: 20,
  },
  commentsPreview: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  commentsPreviewText: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 14,
  },
  commentsContainer: {
    marginBottom: 20,
  },
  commentsHeader: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "bold",
    marginBottom: 12,
  },
  commentItem: {
    flexDirection: "row",
    marginBottom: 8,
    gap: 8,
  },
  commentUsername: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "bold",
  },
  commentText: {
    color: "rgba(255,255,255,0.9)",
    fontSize: 14,
    flex: 1,
  },
  viewAllComments: {
    marginTop: 8,
  },
  viewAllCommentsText: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 14,
  },
  dotsContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 16,
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "rgba(255,255,255,0.3)",
  },
  activeDot: {
    backgroundColor: "#ffffff",
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  sideIndicatorContainer: {
    position: "absolute",
    right: 16,
    top: "50%",
    transform: [{ translateY: -50 }],
    flexDirection: "column",
    alignItems: "center",
    gap: 8,
  },
  sideIndicator: {
    width: 4,
    height: 20,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.3)",
  },
  activeSideIndicator: {
    backgroundColor: "#ffffff",
    width: 6,
    height: 30,
    borderRadius: 3,
  },
})

export default PostViewerModal
