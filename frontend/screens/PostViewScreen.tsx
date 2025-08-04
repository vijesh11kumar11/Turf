







import React, { useState, useEffect } from 'react';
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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { API_BASE_URL } from '../config/env';


interface PostViewScreenProps {
  navigation: any;
  route: {
    params: {
      postId: string;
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


const PostViewScreen: React.FC<PostViewScreenProps> = ({ navigation, route }) => {
  const { postId } = route.params;
  const [post, setPost] = useState<Post | null>(null);
  const [loading, setLoading] = useState(true);
  const [isLiked, setIsLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [comment, setComment] = useState('');
  const [showComments, setShowComments] = useState(false);
  const [shareModalVisible, setShareModalVisible] = useState(false);
  const [followers, setFollowers] = useState<Follower[]>([]);
  const [selectedFollowers, setSelectedFollowers] = useState<string[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [commentLoading, setCommentLoading] = useState(false);


  useEffect(() => {
    loadPost();
    getCurrentUser();
  }, []);


  const getCurrentUser = async () => {
    try {
      const ownerId = await AsyncStorage.getItem('ownerId');
      const userId = await AsyncStorage.getItem('userId');
      // Use ownerId first, fallback to userId for compatibility
      const currentId = ownerId || userId;
      if (currentId) {
        setCurrentUserId(currentId);
      }
    } catch (error) {
      console.error('Error getting current user:', error);
    }
  };


  const loadPost = async () => {
    try {
      setLoading(true);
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
        const postData = response.data.post;
        setPost(postData);
        setLikesCount(postData.likes.length);
       
        // Check if current user has liked the post
        const ownerId = await AsyncStorage.getItem('ownerId');
        const userId = await AsyncStorage.getItem('userId');
        const currentId = ownerId || userId;
        if (currentId) {
          setIsLiked(postData.likes.includes(currentId));
        }
      }
    } catch (error) {
      console.error('Error loading post:', error);
      Alert.alert('Error', 'Failed to load post');
    } finally {
      setLoading(false);
    }
  };


  const handleLike = async () => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      const ownerId = await AsyncStorage.getItem('ownerId');
      const userId = await AsyncStorage.getItem('userId');
      const currentId = ownerId || userId;


      const response = await axios.post(
        `${API_BASE_URL}/turf/posts/${postId}/like`,
        { userId: currentId },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );


      if (response.data.success) {
        setIsLiked(!isLiked);
        setLikesCount(isLiked ? likesCount - 1 : likesCount + 1);
      }
    } catch (error) {
      console.error('Error liking post:', error);
      Alert.alert('Error', 'Failed to like post');
    }
  };


  const handleComment = async () => {
    if (!comment.trim()) return;


    try {
      setCommentLoading(true);
      const token = await AsyncStorage.getItem('authToken');
      const ownerId = await AsyncStorage.getItem('ownerId');
      const userId = await AsyncStorage.getItem('userId');
      const currentId = ownerId || userId;


      const response = await axios.post(
        `${API_BASE_URL}/turf/posts/${postId}/comment`,
        {
          userId: currentId,
          text: comment.trim()
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );


      if (response.data.success) {
        setComment('');
        // Instead of reloading the entire post, just refresh the comments
        await loadPost();
        // Don't show alert, just clear the comment and refresh
      }
    } catch (error) {
      console.error('Error adding comment:', error);
      Alert.alert('Error', 'Failed to add comment');
    } finally {
      setCommentLoading(false);
    }
  };


  const loadFollowers = async () => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      const ownerId = await AsyncStorage.getItem('ownerId');
      const userId = await AsyncStorage.getItem('userId');
      const currentId = ownerId || userId;


      const response = await axios.get(
        `${API_BASE_URL}/follow/${currentId}/followers`,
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
    }
  };


  const handleShare = async () => {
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
      const ownerId = await AsyncStorage.getItem('ownerId');
      const userId = await AsyncStorage.getItem('userId');
      const currentId = ownerId || userId;


      const response = await axios.post(
        `${API_BASE_URL}/turf/posts/${postId}/share`,
        {
          fromUserId: currentId,
          toUserIds: selectedFollowers
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );


      if (response.data.success) {
        Alert.alert('Success', 'Post shared via chat successfully!');
        setShareModalVisible(false);
        setSelectedFollowers([]);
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
        onError={() => console.log('Failed to load follower avatar:', item.profilePicture)}
      />
      <Text style={styles.followerName}>{item.username}</Text>
      {selectedFollowers.includes(item._id) && (
        <Ionicons name="checkmark-circle" size={20} color="#4CAF50" />
      )}
    </TouchableOpacity>
  );


  const renderCommentItem = ({ item }: { item: any }) => (
    <View style={styles.commentItem}>
      <Image
        source={{
          uri: item.userId.profilePicture || 'https://via.placeholder.com/30'
        }}
        style={styles.commentAvatar}
        onError={() => console.log('Failed to load comment avatar:', item.userId.profilePicture)}
      />
      <View style={styles.commentContent}>
        <Text style={styles.commentUsername}>{item.userId.username}</Text>
        <Text style={styles.commentText}>{item.text}</Text>
        <Text style={styles.commentDate}>
          {formatDate(item.createdAt)}
        </Text>
      </View>
    </View>
  );


  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Text>Loading post...</Text>
      </View>
    );
  }


  if (!post) {
    return (
      <View style={styles.errorContainer}>
        <Text>Post not found</Text>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }


  return (
    <ScrollView style={styles.container}>
      {/* Header with back button */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backIcon}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Post</Text>
      </View>


      {/* Profile section */}
      <View style={styles.profileSection}>
        <Image
          source={{
            uri: post.ownerId.profilePicture || 'https://via.placeholder.com/50'
          }}
          style={styles.profilePicture}
          onError={() => console.log('Failed to load profile picture:', post.ownerId.profilePicture)}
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
            onError={() => console.log('Failed to load post image:', post.mediaUrl)}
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
        <TouchableOpacity style={styles.actionButton} onPress={handleLike}>
          <Ionicons
            name={isLiked ? "heart" : "heart-outline"}
            size={24}
            color={isLiked ? "#FF3040" : "#333"}
          />
          <Text style={styles.actionText}>{likesCount}</Text>
        </TouchableOpacity>


        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => setShowComments(!showComments)}
        >
          <Ionicons name="chatbubble-outline" size={24} color="#333" />
          <Text style={styles.actionText}>{post.comments.length}</Text>
        </TouchableOpacity>


        <TouchableOpacity style={styles.actionButton} onPress={handleShare}>
          <Ionicons name="share-outline" size={24} color="#333" />
          <Text style={styles.actionText}>Share</Text>
        </TouchableOpacity>
      </View>


      {/* Post description */}
      <View style={styles.descriptionSection}>
        <Text style={styles.description}>{post.description}</Text>
      </View>


      {/* Upload date */}
      <View style={styles.dateSection}>
        <Text style={styles.uploadDate}>
          Uploaded on {formatDate(post.createdAt)}
        </Text>
      </View>


      {/* Comments section */}
      {showComments && (
        <View style={styles.commentsSection}>
          <View style={styles.commentInputContainer}>
            <TextInput
              style={styles.commentInput}
              placeholder="Add a comment..."
              value={comment}
              onChangeText={setComment}
              multiline
            />
            <TouchableOpacity
              style={styles.commentSubmitButton}
              onPress={handleComment}
              disabled={commentLoading}
            >
              {commentLoading ? (
                <ActivityIndicator size="small" color="#007AFF" />
              ) : (
                <Ionicons name="send" size={20} color="#007AFF" />
              )}
            </TouchableOpacity>
          </View>


          <FlatList
            data={post.comments}
            renderItem={renderCommentItem}
            keyExtractor={(item) => item._id}
            scrollEnabled={false}
          />
        </View>
      )}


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
    </ScrollView>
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
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  backIcon: {
    marginRight: 15,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  backButton: {
    marginTop: 20,
    backgroundColor: '#007AFF',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 5,
  },
  backButtonText: {
    color: '#fff',
    fontWeight: 'bold',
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
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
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
    padding: 15,
  },
  description: {
    fontSize: 16,
    color: '#333',
    lineHeight: 22,
  },
  dateSection: {
    paddingHorizontal: 15,
    paddingBottom: 15,
  },
  uploadDate: {
    fontSize: 12,
    color: '#999',
  },
  commentsSection: {
    borderTopWidth: 1,
    borderTopColor: '#eee',
    padding: 15,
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
  commentUsername: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
  },
  commentText: {
    fontSize: 14,
    color: '#333',
    marginTop: 2,
  },
  commentDate: {
    fontSize: 12,
    color: '#999',
    marginTop: 2,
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


export default PostViewScreen;




