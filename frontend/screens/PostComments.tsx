import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, Button, FlatList } from 'react-native';
import api from '../services/api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../config/env';

interface Comment {
  _id: string;
  user: {
    username: string;
    profilePhoto?: string;
  };
  text: string;
  createdAt: string;
}

interface PostCommentsProps {
  postId: string;
}

export default function PostComments({ postId }: PostCommentsProps) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [text, setText] = useState('');

  const fetchComments = async () => {
    const res = await api.get(`/user/post/comments/${postId}`);
    setComments(res.data.comments);
  };

  const addComment = async () => {
    await api.post(`/user/post/comment/${postId}`, { text });
    setText('');
    fetchComments();
  };

  useEffect(() => { fetchComments(); }, []);

  return (
    <View>
      <FlatList
        data={comments}
        keyExtractor={(item) => item._id}
        renderItem={({ item }) => (
          <Text><Text style={{ fontWeight: 'bold' }}>{item.user?.username || 'User'}: </Text>{item.text}</Text>
        )}
      />
      <TextInput value={text} onChangeText={setText} placeholder="Add a comment..." />
      <Button title="Post" onPress={addComment} />
    </View>
  );
}
