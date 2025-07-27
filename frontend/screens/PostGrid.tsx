import React, { useEffect, useState } from 'react';
import { View, Image, StyleSheet, FlatList, Dimensions, TouchableOpacity } from 'react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../config/env';
import PostDetailModal from './PostDetailModal';

const screenWidth = Dimensions.get('window').width;
const imageSize = screenWidth / 3 - 4;

interface Post {
  _id: string;
  imageUrl: string;
  caption: string;
}

interface PostGridProps {}

const PostGrid: React.FC<PostGridProps> = () => {
  const [posts, setPosts] = useState<Post[]>([]);
  const [selectedPostIndex, setSelectedPostIndex] = useState<number>(0);
  const [modalVisible, setModalVisible] = useState(false);

  const fetchPosts = async () => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      const res = await axios.get(`${API_BASE_URL}/user/post/my-posts`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setPosts(res.data.posts || []);
    } catch (error) {
      console.error('Error fetching posts:', error);
    }
  };

  useEffect(() => {
    fetchPosts();
  }, []);

  const handlePostPress = (post: Post) => {
    const postIndex = posts.findIndex(p => p._id === post._id);
    setSelectedPostIndex(postIndex);
    setModalVisible(true);
  };

  const handleCloseModal = () => {
    setModalVisible(false);
    setSelectedPostIndex(0);
  };

  const handlePostDeleted = (postId: string) => {
    const updatedPosts = posts.filter(post => post._id !== postId);
    setPosts(updatedPosts);
    if (updatedPosts.length === 0) {
      setModalVisible(false);
    }
  };

  const handleCaptionUpdated = (postId: string, newCaption: string) => {
    setPosts(posts.map(post => 
      post._id === postId ? { ...post, caption: newCaption } : post
    ));
  };

  return (
    <View>
      <FlatList
        data={posts}
        keyExtractor={(item) => item._id}
        numColumns={3}
        contentContainerStyle={styles.container}
        renderItem={({ item }) => (
          <TouchableOpacity onPress={() => handlePostPress(item)}>
            <Image source={{ uri: `${API_BASE_URL}${item.imageUrl}` }} style={styles.image} />
          </TouchableOpacity>
        )}
      />
      
      <PostDetailModal
        visible={modalVisible}
        posts={posts}
        initialPostIndex={selectedPostIndex}
        onClose={handleCloseModal}
        onPostDeleted={handlePostDeleted}
        onCaptionUpdated={handleCaptionUpdated}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { marginTop: 10 },
  image: {
    width: imageSize,
    height: imageSize,
    margin: 2,
    borderRadius: 5,
  },
});

export default PostGrid;
