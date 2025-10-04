import React, { useState } from 'react';
import { View, TextInput, Button, StyleSheet, Image, Alert, ActivityIndicator, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import api from '../services/api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { appendFormFile } from '../utils/upload';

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

      // Get the filename
      const filename = image.uri.split('/').pop() || 'post.jpg';

      // Platform-safe file handling
      await appendFormFile(formData, 'image', image.uri, { name: filename, type: 'image/jpeg' });

      formData.append('caption', caption);

      console.log('Uploading from PostUploadModal...');

      await api.post(`/user/post/upload`, formData);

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
