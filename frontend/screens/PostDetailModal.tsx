import React, { useState, useEffect } from 'react';
import { View, Text, Image, StyleSheet, Modal, TouchableOpacity, FlatList, Dimensions, TextInput, Alert, StatusBar } from 'react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../config/env';
import PostLikeButton from './PostLikeButton';
import PostComments from './PostComments';
import SharePostModal from './SharePostModal';

const { width, height } = Dimensions.get('window');

interface Post {
  _id: string;
  imageUrl: string;
  caption: string;
  likesCount?: number;
  likes?: string[];
  createdAt?: string;
  username?: string;
}

interface PostDetailModalProps {
  visible: boolean;
  posts: Post[];
  initialPostIndex: number;
  onClose: () => void;
  onPostDeleted: (postId: string) => void;
  onCaptionUpdated: (postId: string, newCaption: string) => void;
}

const PostDetailModal: React.FC<PostDetailModalProps> = ({ visible, posts, initialPostIndex, onClose, onPostDeleted, onCaptionUpdated }) => {
  const [currentIndex, setCurrentIndex] = useState(initialPostIndex);
  const [showOptionsMenu, setShowOptionsMenu] = useState<string | null>(null);
  const [editingCaption, setEditingCaption] = useState<string | null>(null);
  const [tempCaption, setTempCaption] = useState('');
  const [showComments, setShowComments] = useState<string | null>(null);
  const [shareModalVisible, setShareModalVisible] = useState(false);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);

  useEffect(() => {
    setCurrentIndex(initialPostIndex);
  }, [initialPostIndex]);

  const formatDate = (dateString?: string) => {
    if (!dateString) return "Recently";
    const date = new Date(dateString);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - date.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays === 1) return "1 day ago";
    if (diffDays < 7) return `${diffDays} days ago`;
    if (diffDays < 30) return `${Math.ceil(diffDays / 7)} weeks ago`;
    return `${Math.ceil(diffDays / 30)} months ago`;
  };

  const handleOptionsPress = (postId: string) => {
    console.log('Options button pressed for post:', postId);
    console.log('Current showOptionsMenu state:', showOptionsMenu);
    setShowOptionsMenu(showOptionsMenu === postId ? null : postId);
  };

  const handleEditCaption = (post: Post) => {
    setEditingCaption(post._id);
    setTempCaption(post.caption);
    setShowOptionsMenu(null);
  };

  const handleSaveCaption = async (postId: string) => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      await axios.patch(`${API_BASE_URL}/user/post/edit-caption/${postId}`, 
        { caption: tempCaption },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      
      onCaptionUpdated(postId, tempCaption);
      setEditingCaption(null);
      setTempCaption('');
      Alert.alert('Success', 'Caption updated successfully');
    } catch (error) {
      console.error('Error updating caption:', error);
      Alert.alert('Error', 'Failed to update caption');
    }
  };

  const handleDeletePost = (postId: string) => {
    console.log('Delete button clicked for postId:', postId);
    
    // Simple confirm instead of Alert.alert
    if (confirm('Are you sure you want to delete this post? This action cannot be undone.')) {
      console.log('User confirmed delete for postId:', postId);
      deletePostConfirmed(postId);
    }
    setShowOptionsMenu(null);
  };

  const deletePostConfirmed = async (postId: string) => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      console.log('Making delete request to:', `${API_BASE_URL}/user/post/delete/${postId}`);
      
      const response = await axios.delete(`${API_BASE_URL}/user/post/delete/${postId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      console.log('Delete response:', response.data);
      onPostDeleted(postId);
      alert('Post deleted successfully');
    } catch (error: any) {
      console.error('Error deleting post:', error);
      console.error('Error response:', error.response?.data);
      alert(error.response?.data?.error || 'Failed to delete post');
    }
  };

  const renderPost = ({ item }: { item: Post }) => (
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
        <TouchableOpacity 
          onPress={() => {
            console.log('Three dots button pressed for:', item._id);
            console.log('Screen width:', width);
            handleOptionsPress(item._id);
          }}
          style={styles.moreButton}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={styles.moreText}>•••</Text>
        </TouchableOpacity>
        
        {/* Options Menu */}
        {showOptionsMenu === item._id && (
          <View style={[
            styles.optionsMenu, 
            width < 500 ? { 
              right: -5, 
              top: -80,  // Position above the button on mobile
              backgroundColor: '#fff',
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.3,
              shadowRadius: 4,
              elevation: 15,
            } : { right: 0, top: 40 }
          ]}>
            <TouchableOpacity 
              onPress={() => {
                console.log('Edit caption clicked for:', item._id);
                handleEditCaption(item);
              }}
              style={styles.optionItem}
            >
              <Text style={styles.optionText}>Edit Caption</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              onPress={() => {
                console.log('Delete post clicked for:', item._id);
                handleDeletePost(item._id);
              }}
              style={[styles.optionItem, { borderBottomWidth: 0 }]}
            >
              <Text style={[styles.optionText, styles.deleteText]}>Delete</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Image */}
      <View style={styles.imageContainer}>
        <Image 
          source={{ uri: `${API_BASE_URL}${item.imageUrl}` }} 
          style={styles.postImage}
        />
      </View>

      {/* Actions Row */}
      <View style={styles.actionsRow}>
        <View style={styles.leftActions}>
          {/* Like Button */}
          <View style={styles.actionButton}>
            <PostLikeButton 
              postId={item._id} 
              initialLikesCount={item.likesCount || item.likes?.length || 0}
            />
          </View>
          {/* Comment Button */}
          <TouchableOpacity 
            style={styles.actionButton}
            onPress={() => setShowComments(showComments === item._id ? null : item._id)}
          >
            <Text style={styles.actionIcon}>💬</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={styles.actionButton}
            onPress={() => {
              setSelectedPostId(item._id)
              setShareModalVisible(true)
            }}
          >
            <Text style={styles.actionIcon}>📤</Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity style={styles.actionButton}>
          <Text style={styles.actionIcon}>🔖</Text>
        </TouchableOpacity>
      </View>

      {/* Likes Count */}
      <View style={styles.likesContainer}>
        <Text style={styles.likesText}>{item.likesCount || item.likes?.length || 0} likes</Text>
      </View>
      
      {/* Caption Section */}
      <View style={styles.captionContainer}>
        {editingCaption === item._id ? (
          <View style={styles.editCaptionContainer}>
            <TextInput
              value={tempCaption}
              onChangeText={setTempCaption}
              placeholder="Enter caption (optional)"
              style={styles.captionInput}
              multiline
              maxLength={500}
            />
            <View style={styles.editButtons}>
              <TouchableOpacity 
                onPress={() => setEditingCaption(null)}
                style={[styles.editButton, styles.cancelButton]}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                onPress={() => handleSaveCaption(item._id)}
                style={[styles.editButton, styles.saveButton]}
              >
                <Text style={styles.saveButtonText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <>
            {item.caption && item.caption.trim() !== '' && (
              <View style={styles.captionDisplayContainer}>
                <Text style={styles.captionUsername}>{item.username || "User"}</Text>
                <Text style={styles.captionText}> {item.caption}</Text>
              </View>
            )}
          </>
        )}
      </View>

      {/* Comments Preview */}
      <TouchableOpacity 
        style={styles.commentsPreview}
        onPress={() => setShowComments(showComments === item._id ? null : item._id)}
      >
        <Text style={styles.commentsPreviewText}>View all comments</Text>
      </TouchableOpacity>

      {/* Comments Section */}
      {showComments === item._id && (
        <View style={styles.commentsSection}>
          <PostComments postId={item._id} />
        </View>
      )}
    </View>
  );

  const getItemLayout = (data: any, index: number) => ({
    length: height * 0.85,
    offset: height * 0.85 * index,
    index,
  });

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        {/* Header with close and back button */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.backButton}>
            <Text style={styles.backButtonText}>← Back</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeButtonText}>✕</Text>
          </TouchableOpacity>
        </View>

        {/* Posts List */}
        <FlatList
          data={posts}
          renderItem={renderPost}
          keyExtractor={(item) => item._id}
          showsVerticalScrollIndicator={false}
          getItemLayout={getItemLayout}
          initialScrollIndex={initialPostIndex}
          onScrollToIndexFailed={() => {}}
          contentContainerStyle={styles.flatListContent}
        />
      </View>

      {/* Share Post Modal */}
      <SharePostModal
        postId={selectedPostId || ''}
        isVisible={shareModalVisible}
        onClose={() => {
          setShareModalVisible(false)
          setSelectedPostId(null)
        }}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  header: {
    paddingTop: 50,
    paddingHorizontal: 20,
    paddingBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1,
  },
  backButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  closeButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeButtonText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  flatListContent: {
    paddingTop: 80,
  },
  postContainer: {
    backgroundColor: 'white',
    marginBottom: 0,
  },
  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: '#e0e0e0',
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  avatarText: {
    color: 'white',
    fontSize: 14,
    fontWeight: 'bold',
  },
  userDetails: {
    flex: 1,
  },
  postUsername: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000',
  },
  postTimestamp: {
    fontSize: 12,
    color: '#999',
    marginTop: 1,
  },
  moreButton: {
    padding: 8,
    backgroundColor: 'rgba(240, 240, 240, 0.8)',
    borderRadius: 15,
    minWidth: 30,
    minHeight: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  moreText: {
    fontSize: 16,
    color: '#333',
    fontWeight: 'bold',
    textAlign: 'center',
    lineHeight: 16,
  },
  optionsButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  optionsText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  optionsMenu: {
    position: 'absolute',
    top: 40,
    right: 0,
    backgroundColor: '#fff',
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 10,
    minWidth: 120,
    maxWidth: 150,
    zIndex: 9999,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  optionItem: {
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
    minHeight: 50,
    justifyContent: 'center',
  },
  optionText: {
    fontSize: 16,
    color: '#333',
    textAlign: 'center',
  },
  deleteText: {
    color: '#ff4444',
    fontWeight: 'bold',
  },
  postImage: {
    width: width,
    height: width,
  },
  imageContainer: {
    width: width,
    height: width,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 8,
  },
  leftActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionButton: {
    marginRight: 15,
    padding: 5,
  },
  actionIcon: {
    fontSize: 24,
  },
  likesContainer: {
    paddingHorizontal: 15,
    paddingBottom: 8,
  },
  likesText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000',
  },
  captionContainer: {
    paddingHorizontal: 15,
    paddingBottom: 10,
  },
  captionDisplayContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  captionUsername: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000',
  },
  captionText: {
    fontSize: 14,
    color: '#000',
    lineHeight: 18,
  },
  commentsPreview: {
    paddingHorizontal: 15,
    paddingBottom: 10,
  },
  commentsPreviewText: {
    fontSize: 14,
    color: '#999',
  },
  commentsSection: {
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
    backgroundColor: '#f9f9f9',
  },
  editCaptionContainer: {
    width: '100%',
  },
  captionInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 6,
    padding: 10,
    fontSize: 14,
    minHeight: 60,
    textAlignVertical: 'top',
    marginBottom: 10,
  },
  editButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  editButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 6,
    alignItems: 'center',
    marginHorizontal: 5,
  },
  cancelButton: {
    backgroundColor: '#f0f0f0',
  },
  saveButton: {
    backgroundColor: '#007AFF',
  },
  cancelButtonText: {
    color: '#666',
    fontWeight: 'bold',
  },
  saveButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
});

export default PostDetailModal;
