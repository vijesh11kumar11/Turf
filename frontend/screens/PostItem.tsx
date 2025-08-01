import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import SharePostModal from './SharePostModal';

interface PostItemProps {
  post: {
    _id: string;
    caption: string;
    image: string;
    userId: {
      userId: string;
      username: string;
      profilePhoto?: string;
    };
    createdAt: string;
  };
}

const PostItem: React.FC<PostItemProps> = ({ post }) => {
  const [isModalVisible, setModalVisible] = useState(false);

  const openModal = () => setModalVisible(true);
  const closeModal = () => setModalVisible(false);

  return (
    <View style={styles.container}>
      <Image source={{ uri: post.image }} style={styles.postImage} />
      <View style={styles.postContent}>
        <Text style={styles.caption}>{post.caption}</Text>
        <TouchableOpacity style={styles.shareButton} onPress={openModal}>
          <Text style={styles.shareIcon}>↗</Text>
          <Text style={styles.shareText}>Share</Text>
        </TouchableOpacity>
      </View>
      <SharePostModal
        postId={post._id}
        isVisible={isModalVisible}
        onClose={closeModal}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
    backgroundColor: '#fff',
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  postImage: {
    width: '100%',
    height: 300,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
  },
  postContent: {
    padding: 16,
  },
  caption: {
    fontSize: 14,
    color: '#333',
    marginBottom: 12,
    lineHeight: 20,
  },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    backgroundColor: '#f0f0f0',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  shareIcon: {
    fontSize: 16,
    marginRight: 4,
    color: '#007AFF',
  },
  shareText: {
    fontSize: 14,
    color: '#007AFF',
    fontWeight: '600',
  },
});

export default PostItem;
