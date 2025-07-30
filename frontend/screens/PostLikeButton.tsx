import React, { useState, useEffect } from 'react';
import { TouchableOpacity, Text } from 'react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../config/env';

interface PostLikeButtonProps {
  postId: string;
  initialLiked?: boolean;
  onLikeChange?: (liked: boolean, likesCount: number) => void;
}

export default function PostLikeButton({ postId, initialLiked = false, onLikeChange }: PostLikeButtonProps) {
  const [liked, setLiked] = useState(initialLiked);

  const toggleLike = async () => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      const res = await axios.post(`${API_BASE_URL}/user/post/like/${postId}`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      const newLikedStatus = res.data.liked;
      setLiked(newLikedStatus);
      
      if (onLikeChange) {
        onLikeChange(newLikedStatus, res.data.likesCount || 0);
      }
    } catch (error) {
      console.error('Error toggling like:', error);
    }
  };

  return (
    <TouchableOpacity onPress={toggleLike}>
      <Text style={{ fontSize: 24 }}>{liked ? '❤️' : '🤍'}</Text>
    </TouchableOpacity>
  );
}
