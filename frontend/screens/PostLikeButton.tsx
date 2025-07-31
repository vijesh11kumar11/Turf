import React, { useState, useEffect } from 'react';
import { TouchableOpacity, Text, View, StyleSheet } from 'react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../config/env';

interface PostLikeButtonProps {
  postId: string;
  initialLiked?: boolean;
  initialLikesCount?: number;
  onLikeChange?: (liked: boolean, likesCount: number) => void;
}

export default function PostLikeButton({ postId, initialLiked = false, initialLikesCount = 0, onLikeChange }: PostLikeButtonProps) {
  const [liked, setLiked] = useState(initialLiked);
  const [likesCount, setLikesCount] = useState(initialLikesCount);

  const toggleLike = async () => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      const res = await axios.post(`${API_BASE_URL}/user/post/like/${postId}`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      const newLikedStatus = res.data.liked;
      const newLikesCount = res.data.likesCount || 0;
      
      setLiked(newLikedStatus);
      setLikesCount(newLikesCount);
      
      if (onLikeChange) {
        onLikeChange(newLikedStatus, newLikesCount);
      }
    } catch (error) {
      console.error('Error toggling like:', error);
    }
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={toggleLike} style={styles.heartButton}>
        <Text style={styles.heartIcon}>{liked ? '❤️' : '🤍'}</Text>
      </TouchableOpacity>
      <Text style={styles.likesText}>{likesCount} likes</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  heartButton: {
    padding: 4,
  },
  heartIcon: {
    fontSize: 24,
  },
  likesText: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
});
