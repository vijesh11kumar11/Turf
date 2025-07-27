import React, { useState } from 'react';
import { View, TextInput, Button, StyleSheet, Image, Alert, ActivityIndicator } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../config/env';

const PostUploadModal = () => {
  const [image, setImage] = useState<any>(null);
  const [caption, setCaption] = useState('');
  const [loading, setLoading] = useState(false);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
    });
    if (!result.canceled && result.assets.length > 0) {
      setImage(result.assets[0]);
    }
  };

  const uploadPost = async () => {
    if (!image) return Alert.alert('Select an image first');
    setLoading(true);

    try {
      const token = await AsyncStorage.getItem('authToken');
      const formData = new FormData();
      const response = await fetch(image.uri);
      const blob = await response.blob();

      const filename = image.uri.split('/').pop() || 'post.jpg';

      formData.append('image', new File([blob], filename, { type: blob.type }));
      formData.append('caption', caption);

      await axios.post(`${API_BASE_URL}/user/post/upload`, formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data',
        },
      });

      Alert.alert('Success', 'Post uploaded successfully');
      setImage(null);
      setCaption('');
    } catch (err) {
      Alert.alert('Error', 'Failed to upload post');
      console.error('Upload error:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      {image && <Image source={{ uri: image.uri }} style={styles.preview} />}
      <Button title="Choose Image" onPress={pickImage} />
      <TextInput
        value={caption}
        onChangeText={setCaption}
        placeholder="Add caption (optional)"
        style={styles.input}
      />
      {loading ? (
        <ActivityIndicator size="large" color="#007AFF" style={{ marginVertical: 10 }} />
      ) : (
        <Button title="Post" onPress={uploadPost} />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { marginVertical: 20 },
  preview: { width: '100%', height: 200, marginBottom: 10 },
  input: { borderWidth: 1, padding: 10, marginBottom: 10, borderRadius: 5 },
});

export default PostUploadModal;
