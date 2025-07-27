import React, { useState, useEffect } from 'react';
import { View, Text, Image, StyleSheet, Modal, TouchableOpacity, FlatList, Dimensions, TextInput, Alert } from 'react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../config/env';

const screenWidth = Dimensions.get('window').width;
const screenHeight = Dimensions.get('window').height;

interface Post {
  _id: string;
  imageUrl: string;
  caption: string;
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

  useEffect(() => {
    setCurrentIndex(initialPostIndex);
  }, [initialPostIndex]);

  const handleOptionsPress = (postId: string) => {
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
      {/* Three dots menu */}
      <View style={styles.postHeader}>
        <TouchableOpacity 
          onPress={() => handleOptionsPress(item._id)}
          style={styles.optionsButton}
        >
          <Text style={styles.optionsText}>•••</Text>
        </TouchableOpacity>
        
        {/* Options Menu */}
        {showOptionsMenu === item._id && (
          <View style={styles.optionsMenu}>
            <TouchableOpacity 
              onPress={() => handleEditCaption(item)}
              style={styles.optionItem}
            >
              <Text style={styles.optionText}>Edit Caption</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              onPress={() => handleDeletePost(item._id)}
              style={styles.optionItem}
            >
              <Text style={[styles.optionText, styles.deleteText]}>Delete</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Post Image */}
      <Image 
        source={{ uri: `${API_BASE_URL}${item.imageUrl}` }} 
        style={styles.postImage}
        resizeMode="cover"
      />
      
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
              <Text style={styles.captionText}>{item.caption}</Text>
            )}
          </>
        )}
      </View>
    </View>
  );

  const getItemLayout = (data: any, index: number) => ({
    length: screenHeight * 0.85,
    offset: screenHeight * 0.85 * index,
    index,
  });

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        {/* Header with close button */}
        <View style={styles.header}>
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
    justifyContent: 'flex-end',
    position: 'absolute',
    top: 0,
    right: 0,
    zIndex: 1,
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
    height: screenHeight * 0.85,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  postHeader: {
    position: 'absolute',
    top: 10,
    right: 20,
    zIndex: 2,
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
    top: 35,
    right: 0,
    backgroundColor: '#fff',
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
    minWidth: 120,
  },
  optionItem: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  optionText: {
    fontSize: 14,
    color: '#333',
  },
  deleteText: {
    color: '#ff4444',
    fontWeight: 'bold',
  },
  postImage: {
    width: screenWidth * 0.9,
    height: screenHeight * 0.55,
    borderRadius: 10,
    backgroundColor: '#111',
  },
  captionContainer: {
    backgroundColor: '#fff',
    padding: 15,
    margin: 10,
    borderRadius: 8,
    width: screenWidth * 0.9,
    maxHeight: screenHeight * 0.2,
  },
  captionText: {
    fontSize: 14,
    color: '#333',
    lineHeight: 20,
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
