import React, { useEffect, useState } from 'react';
import { View, Text, Image, FlatList, ActivityIndicator, StyleSheet, TouchableOpacity } from 'react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../config/env';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';
import PostLikeButton from './PostLikeButton';
import PostComments from './PostComments';

type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'UserProfile'>;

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

const UserFeed = () => {
  const navigation = useNavigation<NavigationProp>();
  const [feed, setFeed] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [showComments, setShowComments] = useState<string | null>(null);

  const fetchFeed = async () => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      const res = await axios.get(`${API_BASE_URL}/user/post/feed`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setFeed(res.data.posts);
    } catch (err) {
      console.error('Error loading feed:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFeed();
  }, []);

  const renderPost = ({ item }: { item: FeedPost }) => (
    <View style={styles.postContainer}>
      <View style={styles.userInfo}>
        <Image source={{ uri: `${API_BASE_URL}${item.user.profilePhoto}` }} style={styles.avatar} />
        <TouchableOpacity 
          onPress={() => navigation.navigate('UserProfile', { 
            userId: item.user.userId, 
            username: item.user.username 
          })}
        >
          <Text style={styles.username}>{item.user.username}</Text>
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

  return loading ? (
    <ActivityIndicator size="large" color="#007AFF" />
  ) : (
    <FlatList
      data={feed}
      keyExtractor={(item) => item._id}
      renderItem={renderPost}
      contentContainerStyle={{ paddingBottom: 20 }}
    />
  );
};

const styles = StyleSheet.create({
  postContainer: {
    marginVertical: 10,
    backgroundColor: '#fff',
    borderRadius: 8,
    overflow: 'hidden',
    elevation: 3,
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
  },
  avatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    marginRight: 10,
  },
  username: {
    fontWeight: 'bold',
    color: '#3498db',
  },
  postImage: {
    width: '100%',
    height: 300,
  },
  postActions: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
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
  captionContainer: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  captionText: {
    lineHeight: 18,
  },
  captionUsername: {
    fontWeight: 'bold',
    color: '#3498db',
  },
  caption: {
    padding: 10,
  },
});

export default UserFeed;
