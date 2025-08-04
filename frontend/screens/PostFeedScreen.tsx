import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  Alert,
  ScrollView,
  TextInput,
  Modal,
  FlatList,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { API_BASE_URL } from '../config/env';


interface PostFeedScreenProps {
  navigation: any;
  route: {
    params: {
      postId: string;
      ownerId: string;
    };
  };
}


interface Post {
  _id: string;
  ownerId: {
    _id: string;
    username: string;
    profilePicture?: string;
  };
  turfId: {
    _id: string;
    name: string;
  };
  description: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  likes: string[];
  comments: Array<{
    _id: string;
    userId: {
      _id: string;
      username: string;
      profilePicture?: string;
      turfName?: string;
    };
    text: string;
    createdAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
}


interface Follower {
  _id: string;
  username: string;
  profilePicture?: string;
}


const { height: screenHeight } = Dimensions.get('window');


const PostFeedScreen: React.FC<PostFeedScreenProps> = ({ navigation, route }) => {
  const { postId, ownerId } = route.params;
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [expandedComments, setExpandedComments] = useState<{ [key: string]: boolean }>({});
  const [newComments, setNewComments] = useState<{ [key: string]: string }>({});
  const [commentLoading, setCommentLoading] = useState<{ [key: string]: boolean }>({});
  const [shareModalVisible, setShareModalVisible] = useState(false);
  const [sharePostId, setSharePostId] = useState<string>('');
  const [followers, setFollowers] = useState<Follower[]>([]);
  const [selectedFollowers, setSelectedFollowers] = useState<string[]>([]);
  const [commentModalVisible, setCommentModalVisible] = useState(false);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const scrollViewRef = useRef<ScrollView>(null);


  useEffect(() => {
    loadFeed();
    getCurrentUser();
  }, []);


  const getCurrentUser = async () => {
    try {
      const ownerId = await AsyncStorage.getItem('ownerId');
      const userId = await AsyncStorage.getItem('userId');
      const currentId = ownerId || userId;
      if (currentId) {
        setCurrentUserId(currentId);
      }
    } catch (error) {
      console.error('Error getting current user:', error);
    }
  };


  const loadFeed = async () => {
    try {
      setLoading(true);
      const token = await AsyncStorage.getItem('authToken');
     
      // Get all posts from this owner to create a feed
      const response = await axios.get(
        `${API_BASE_URL}/turf/${ownerId}/posts`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );


      if (response.data.success) {
        let allPosts = response.data.posts || [];
       
        // Sort posts to put the selected post first
        allPosts = allPosts.sort((a: Post, b: Post) => {
          if (a._id === postId) return -1;
          if (b._id === postId) return 1;
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        });


        // Load detailed data for each post including comments
        const postsWithDetails = await Promise.all(
          allPosts.map(async (post: Post) => {
            try {
              const detailResponse = await axios.get(
                `${API_BASE_URL}/turf/posts/${post._id}`,
                {
                  headers: {
                    Authorization: `Bearer ${token}`,
                  },
                }
              );
              return detailResponse.data.success ? detailResponse.data.post : post;
            } catch (error) {
              console.error('Error loading post details:', error);
              return post;
            }
          })
        );


        setPosts(postsWithDetails);
      }
    } catch (error) {
      console.error('Error loading feed:', error);
      Alert.alert('Error', 'Failed to load posts');
    } finally {
      setLoading(false);
    }
  };


  const handleLike = async (postId: string) => {
    try {
      const token = await AsyncStorage.getItem('authToken');


      const response = await axios.post(
        `${API_BASE_URL}/turf/posts/${postId}/like`,
        { userId: currentUserId },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );


      if (response.data.success) {
        setPosts(prevPosts =>
          prevPosts.map(post => {
            if (post._id === postId) {
              const isLiked = post.likes.includes(currentUserId);
              const newLikes = isLiked
                ? post.likes.filter(id => id !== currentUserId)
                : [...post.likes, currentUserId];
              return { ...post, likes: newLikes };
            }
            return post;
          })
        );
      }
    } catch (error) {
      console.error('Error liking post:', error);
      Alert.alert('Error', 'Failed to like post');
    }
  };


  const handleComment = async (postId: string) => {
    const commentText = newComments[postId];
    if (!commentText?.trim()) return;


    try {
      setCommentLoading(prev => ({ ...prev, [postId]: true }));
      const token = await AsyncStorage.getItem('authToken');


      const response = await axios.post(
        `${API_BASE_URL}/turf/posts/${postId}/comment`,
        {
          userId: currentUserId,
          text: commentText.trim()
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );


      if (response.data.success) {
        setNewComments(prev => ({ ...prev, [postId]: '' }));
        // Reload the specific post to get updated comments
        loadPostComments(postId);
      }
    } catch (error) {
      console.error('Error adding comment:', error);
      Alert.alert('Error', 'Failed to add comment');
    } finally {
      setCommentLoading(prev => ({ ...prev, [postId]: false }));
    }
  };


  const loadPostComments = async (postId: string) => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      const response = await axios.get(
        `${API_BASE_URL}/turf/posts/${postId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );


      if (response.data.success) {
        console.log('Loaded post with comments:', JSON.stringify(response.data.post.comments, null, 2));
       
        setPosts(prevPosts =>
          prevPosts.map(post =>
            post._id === postId ? response.data.post : post
          )
        );
       
        // Also update selectedPost if it's the same post
        if (selectedPost && selectedPost._id === postId) {
          setSelectedPost(response.data.post);
        }
      }
    } catch (error) {
      console.error('Error loading comments:', error);
    }
  };


  const toggleComments = (postId: string) => {
    console.log('Toggle comments for post:', postId);
    const post = posts.find(p => p._id === postId);
    if (post) {
      console.log('Post comments:', JSON.stringify(post.comments, null, 2)); // Better debug log
      console.log('First comment userId:', post.comments[0]?.userId); // Check first comment
      setSelectedPost(post);
      setCommentModalVisible(true);
    }
  };


  const loadFollowers = async () => {
    try {
      const token = await AsyncStorage.getItem('authToken');


      const response = await axios.get(
        `${API_BASE_URL}/follow/${currentUserId}/followers`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );


      if (response.data.success) {
        setFollowers(response.data.followers);
      }
    } catch (error) {
      console.error('Error loading followers:', error);
      Alert.alert('Error', 'Failed to load followers');
    }
  };


  const handleShare = async (postId: string) => {
    setSharePostId(postId);
    setShareModalVisible(true);
    await loadFollowers();
  };


  const toggleFollowerSelection = (followerId: string) => {
    setSelectedFollowers(prev =>
      prev.includes(followerId)
        ? prev.filter(id => id !== followerId)
        : [...prev, followerId]
    );
  };


  const sendToSelectedFollowers = async () => {
    if (selectedFollowers.length === 0) {
      Alert.alert('Error', 'Please select at least one follower');
      return;
    }


    try {
      const token = await AsyncStorage.getItem('authToken');


      const response = await axios.post(
        `${API_BASE_URL}/turf/posts/${sharePostId}/share`,
        {
          fromUserId: currentUserId,
          toUserIds: selectedFollowers
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );


      if (response.data.success) {
        Alert.alert('Success', 'Post shared successfully!');
        setShareModalVisible(false);
        setSelectedFollowers([]);
        setSharePostId('');
      }
    } catch (error) {
      console.error('Error sharing post:', error);
      Alert.alert('Error', 'Failed to share post');
    }
  };


  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString() + ' at ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };


  const handleUserProfileNavigation = (userId: string) => {
    console.log('Navigate to user profile:', userId);
   
    // Close the comments modal first
    setCommentModalVisible(false);
   
    // Navigate to the user's profile based on the userId
    // You can navigate to either TurfProfileView for owners or a UserProfile screen for regular users
    navigation.navigate('TurfProfileView', {
      ownerId: userId
    });
  };


  const renderPost = (post: Post, index: number) => {
    const isLiked = post.likes.includes(currentUserId);
    const isCommentsExpanded = expandedComments[post._id];


    return (
      <View key={post._id} style={styles.postContainer}>
        {/* Profile section */}
        <View style={styles.profileSection}>
          <Image
            source={{
              uri: post.ownerId.profilePicture || 'https://via.placeholder.com/50'
            }}
            style={styles.profilePicture}
          />
          <View style={styles.profileInfo}>
            <Text style={styles.username}>{post.ownerId.username}</Text>
            <Text style={styles.turfName}>{post.turfId.name}</Text>
          </View>
        </View>


        {/* Post media */}
        <View style={styles.mediaContainer}>
          {post.mediaType === 'image' ? (
            <Image
              source={{ uri: post.mediaUrl }}
              style={styles.postImage}
            />
          ) : (
            <View style={styles.videoPlaceholder}>
              <Ionicons name="play-circle" size={60} color="#fff" />
              <Text style={styles.videoText}>Video Reel</Text>
            </View>
          )}
        </View>


        {/* Action buttons */}
        <View style={styles.actionBar}>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => handleLike(post._id)}
          >
            <Ionicons
              name={isLiked ? "heart" : "heart-outline"}
              size={24}
              color={isLiked ? "#FF3040" : "#333"}
            />
            <Text style={styles.actionText}>{post.likes.length}</Text>
          </TouchableOpacity>


          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => toggleComments(post._id)}
          >
            <Ionicons name="chatbubble-outline" size={24} color="#333" />
            <Text style={styles.actionText}>{post.comments.length}</Text>
          </TouchableOpacity>


          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => handleShare(post._id)}
          >
            <Ionicons name="share-outline" size={24} color="#333" />
            <Text style={styles.actionText}>Share</Text>
          </TouchableOpacity>
        </View>


        {/* Post description */}
        <View style={styles.descriptionSection}>
          <Text style={styles.description}>{post.description}</Text>
          <Text style={styles.uploadDate}>
            {formatDate(post.createdAt)}
          </Text>
        </View>
      </View>
    );
  };


  const renderFollowerItem = ({ item }: { item: Follower }) => (
    <TouchableOpacity
      style={[
        styles.followerItem,
        selectedFollowers.includes(item._id) && styles.selectedFollowerItem
      ]}
      onPress={() => toggleFollowerSelection(item._id)}
    >
      <Image
        source={{
          uri: item.profilePicture || 'https://via.placeholder.com/40'
        }}
        style={styles.followerAvatar}
      />
      <Text style={styles.followerName}>{item.username}</Text>
      {selectedFollowers.includes(item._id) && (
        <Ionicons name="checkmark-circle" size={20} color="#4CAF50" />
      )}
    </TouchableOpacity>
  );


  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" />
        <Text>Loading posts...</Text>
      </View>
    );
  }


  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backIcon}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Posts</Text>
      </View>


      {/* Posts feed */}
      <ScrollView
        ref={scrollViewRef}
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
      >
        {posts.map((post, index) => renderPost(post, index))}
      </ScrollView>


      {/* Share Modal */}
      <Modal
        visible={shareModalVisible}
        animationType="slide"
        transparent={true}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Share with followers</Text>
              <TouchableOpacity
                onPress={() => setShareModalVisible(false)}
              >
                <Ionicons name="close" size={24} color="#333" />
              </TouchableOpacity>
            </View>


            <FlatList
              data={followers}
              renderItem={renderFollowerItem}
              keyExtractor={(item) => item._id}
              style={styles.followersList}
            />


            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={[
                  styles.sendButton,
                  selectedFollowers.length === 0 && styles.sendButtonDisabled
                ]}
                onPress={sendToSelectedFollowers}
                disabled={selectedFollowers.length === 0}
              >
                <Text style={styles.sendButtonText}>
                  Send ({selectedFollowers.length})
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>


      {/* Comments Modal */}
      <Modal
        visible={commentModalVisible}
        animationType="slide"
        transparent={true}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Comments</Text>
              <TouchableOpacity
                onPress={() => setCommentModalVisible(false)}
              >
                <Ionicons name="close" size={24} color="#333" />
              </TouchableOpacity>
            </View>


            {/* Comment input at the top */}
            <View style={styles.commentInputSection}>
              <View style={styles.commentInputContainer}>
                <TextInput
                  style={styles.commentInput}
                  placeholder="Add a comment..."
                  value={selectedPost ? (newComments[selectedPost._id] || '') : ''}
                  onChangeText={(text) => selectedPost && setNewComments(prev => ({ ...prev, [selectedPost._id]: text }))}
                  multiline
                />
                <TouchableOpacity
                  style={styles.commentSubmitButton}
                  onPress={() => selectedPost && handleComment(selectedPost._id)}
                  disabled={selectedPost ? commentLoading[selectedPost._id] : true}
                >
                  {selectedPost && commentLoading[selectedPost._id] ? (
                    <ActivityIndicator size="small" color="#007AFF" />
                  ) : (
                    <Ionicons name="send" size={20} color="#007AFF" />
                  )}
                </TouchableOpacity>
              </View>
            </View>


            {/* Comments list */}
            <FlatList
              data={selectedPost?.comments || []}
              renderItem={({ item: comment }) => {
                // Enhanced debug logging
                console.log('Rendering comment ID:', comment._id);
                console.log('Comment userId object:', JSON.stringify(comment.userId, null, 2));
               
                // Handle the case where userId might be just an ID string
                let username = 'Unknown User';
                let turfName = null;
                let profilePicture = 'https://via.placeholder.com/40';
               
                if (comment.userId) {
                  if (typeof comment.userId === 'string') {
                    // userId is just an ID, not populated
                    username = 'User ID: ' + (comment.userId as string).slice(-4); // Show last 4 chars
                    console.log('UserId not populated, just ID:', comment.userId);
                  } else if (typeof comment.userId === 'object') {
                    // userId is populated object
                    username = comment.userId.username || 'User';
                    turfName = comment.userId.turfName || null;
                    profilePicture = comment.userId.profilePicture || 'https://via.placeholder.com/40';
                  }
                }
               
                return (
                  <View style={styles.commentListItem}>
                    <Image
                      source={{ uri: profilePicture }}
                      style={styles.followerAvatar}
                      onError={(error) => {
                        console.log('Comment avatar failed to load:', profilePicture);
                        console.log('Error:', error);
                      }}
                    />
                    <View style={styles.commentContentFlex}>
                      <View style={styles.commentUserInfo}>
                        <TouchableOpacity
                          onPress={() => {
                            if (comment.userId && typeof comment.userId === 'object' && comment.userId._id) {
                              handleUserProfileNavigation(comment.userId._id);
                            } else if (typeof comment.userId === 'string') {
                              handleUserProfileNavigation(comment.userId);
                            }
                          }}
                          disabled={username === 'Unknown User' || username.startsWith('User ID:')}
                        >
                          <Text style={[
                            styles.commentUsername,
                            (username !== 'Unknown User' && !username.startsWith('User ID:')) && styles.clickableUsername
                          ]}>
                            {username}
                          </Text>
                        </TouchableOpacity>
                        {turfName && (
                          <Text style={styles.commentTurfName}> • {turfName}</Text>
                        )}
                        {!turfName && username !== 'Unknown User' && !username.startsWith('User ID:') && (
                          <Text style={styles.commentTurfName}> • Turf Owner</Text>
                        )}
                      </View>
                      <Text style={styles.commentText}>{comment.text || ''}</Text>
                      <Text style={styles.commentDate}>
                        {comment.createdAt ? formatDate(comment.createdAt) : 'Unknown date'}
                      </Text>
                    </View>
                  </View>
                );
              }}
              keyExtractor={(item) => item._id || Math.random().toString()}
              style={styles.commentsList}
              ListEmptyComponent={() => (
                <View style={styles.noCommentsContainer}>
                  <Text style={styles.noCommentsText}>No comments yet. Be the first to comment!</Text>
                </View>
              )}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
};


const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    paddingTop: 45,
  },
  backIcon: {
    marginRight: 15,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  scrollView: {
    flex: 1,
  },
  postContainer: {
    backgroundColor: '#fff',
    marginBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  profileSection: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
  },
  profilePicture: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginRight: 12,
  },
  profileInfo: {
    flex: 1,
  },
  username: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  turfName: {
    fontSize: 14,
    color: '#666',
    marginTop: 2,
  },
  mediaContainer: {
    width: '100%',
    aspectRatio: 1,
  },
  postImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  videoPlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoText: {
    color: '#fff',
    marginTop: 10,
    fontSize: 16,
  },
  actionBar: {
    flexDirection: 'row',
    padding: 15,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 20,
  },
  actionText: {
    marginLeft: 5,
    fontSize: 14,
    color: '#333',
  },
  descriptionSection: {
    paddingHorizontal: 15,
    paddingBottom: 15,
  },
  description: {
    fontSize: 16,
    color: '#333',
    lineHeight: 22,
    marginBottom: 5,
  },
  uploadDate: {
    fontSize: 12,
    color: '#999',
  },
  commentsSection: {
    paddingHorizontal: 15,
    paddingBottom: 15,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
    paddingTop: 15,
  },
  commentInputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginBottom: 15,
  },
  commentInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 10,
    maxHeight: 100,
    marginRight: 10,
  },
  commentSubmitButton: {
    padding: 10,
  },
  commentItem: {
    flexDirection: 'row',
    marginBottom: 15,
  },
  commentAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    marginRight: 10,
  },
  commentContent: {
    flex: 1,
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  commentUsername: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
    marginRight: 8,
  },
  clickableUsername: {
    color: '#007AFF',
    textDecorationLine: 'underline',
  },
  commentTurfName: {
    fontSize: 12,
    color: '#666',
  },
  commentText: {
    fontSize: 14,
    color: '#333',
    marginBottom: 2,
  },
  noCommentsText: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
    fontStyle: 'italic',
    padding: 20,
  },
  commentDate: {
    fontSize: 12,
    color: '#999',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '80%',
  },
  noCommentsContainer: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentInputSection: {
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  commentListItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  commentContentFlex: {
    flex: 1,
    marginLeft: 5,
  },
  commentUserInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  commentsList: {
    maxHeight: 400,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  followersList: {
    maxHeight: 400,
  },
  followerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  selectedFollowerItem: {
    backgroundColor: '#e3f2fd',
  },
  followerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
  },
  followerName: {
    flex: 1,
    fontSize: 16,
    color: '#333',
  },
  modalFooter: {
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  sendButton: {
    backgroundColor: '#007AFF',
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: '#ccc',
  },
  sendButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});


export default PostFeedScreen;




