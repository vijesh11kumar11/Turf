import React, { useEffect, useState } from 'react';
import { View, Image, StyleSheet, FlatList, Dimensions, TouchableOpacity } from 'react-native';
import api from '../services/api';
import resolveMediaUrl from '../utils/media';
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
      const res = await api.get(`/user/post/my-posts`);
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
            <Image source={{ uri: resolveMediaUrl(item.imageUrl) }} style={styles.image} />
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
