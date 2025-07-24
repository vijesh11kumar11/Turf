import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Image,
  Alert,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import axios from 'axios';
import { API_BASE_URL } from '../config/env';
import AsyncStorage from '@react-native-async-storage/async-storage';

type MediaAsset = {
  uri: string;
  type: string;
  width?: number;
  height?: number;
};

interface PostUploadScreenProps {
  navigation: any;
  route: any;
}

const PostUploadScreen: React.FC<PostUploadScreenProps> = ({ navigation, route }) => {
  const [description, setDescription] = useState('');
  const [media, setMedia] = useState<MediaAsset | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [contentType, setContentType] = useState<'post' | 'reel'>('post');

  // Function to pick an image
  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.8,
    });
    if (!result.canceled && result.assets.length > 0) {
      const asset = result.assets[0];
      setMedia({
        uri: asset.uri,
        type: asset.type || 'image',
        width: asset.width,
        height: asset.height,
      });
    }
  };

  // Function to pick a video
  const pickVideo = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
      allowsEditing: true,
      quality: 0.8,
    });
    if (!result.canceled && result.assets.length > 0) {
      const asset = result.assets[0];
      setMedia({
        uri: asset.uri,
        type: asset.type || 'video',
        width: asset.width,
        height: asset.height,
      });
    }
  };

  // Function to handle post upload
  const handleUploadPost = async () => {
    if (!media) {
      Alert.alert('Error', 'Please select an image or video.');
      return;
    }

    if (!description.trim()) {
      Alert.alert('Error', 'Please enter a description.');
      return;
    }

    try {
      setIsUploading(true);
      
      // Get auth token
      const token = await AsyncStorage.getItem('authToken');
      if (!token) {
        Alert.alert('Error', 'Please login first.');
        return;
      }

      const formData = new FormData();
      formData.append('description', description);

      // Handle file upload differently for web vs mobile
      if (media.uri.startsWith('data:')) {
        // Web environment - convert data URI to blob
        const response = await fetch(media.uri);
        const blob = await response.blob();
        
        // Create a File object instead of just a blob to preserve filename
        const fileExtension = media.type === 'image' ? 'jpg' : 'mp4';
        const fileName = `media_${Date.now()}.${fileExtension}`;
        
        // Create a File object for better compatibility
        const file = new File([blob], fileName, { 
          type: media.type === 'image' ? 'image/jpeg' : 'video/mp4' 
        });
        
        formData.append('media', file);
        console.log('📎 Appended file object:', { name: file.name, type: file.type, size: file.size });
      } else {
        // Mobile environment - use the standard format
        formData.append('media', {
          uri: media.uri,
          name: media.uri.split('/').pop() || 'media',
          type: media.type === 'image' ? 'image/jpeg' : 'video/mp4',
        } as any);
        console.log('📎 Appended mobile file object');
      }

      console.log('--- Upload Debug ---');
      console.log('Description:', description);
      console.log('Media type:', media.type);
      console.log('Media URI type:', media.uri.startsWith('data:') ? 'data URI' : 'file URI');

      const response = await axios.post(`${API_BASE_URL}/turf/upload-post`, formData, {
        headers: { 
          'Content-Type': 'multipart/form-data',
          'Authorization': `Bearer ${token}`,
        },
        timeout: 30000, // 30 second timeout for large files
      });

      Alert.alert('Success', 'Post uploaded successfully!');
      navigation.goBack(); // Go back to profile screen
    } catch (err: any) {
      console.error('Upload error:', err.response?.data || err.message);
      Alert.alert('Error', err.response?.data?.error || 'Failed to upload post.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Upload Content</Text>
      
      {/* Content Type Selector */}
      <View style={styles.typeSelector}>
        <TouchableOpacity
          style={[styles.typeButton, contentType === 'post' && styles.activeType]}
          onPress={() => setContentType('post')}
        >
          <Text style={[styles.typeText, contentType === 'post' && styles.activeTypeText]}>
            📷 Post
          </Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={[styles.typeButton, contentType === 'reel' && styles.activeType]}
          onPress={() => setContentType('reel')}
        >
          <Text style={[styles.typeText, contentType === 'reel' && styles.activeTypeText]}>
            🎥 Reel
          </Text>
        </TouchableOpacity>
      </View>

      <TextInput
        style={styles.input}
        placeholder={`Enter ${contentType} description`}
        value={description}
        onChangeText={setDescription}
        multiline
      />

      <View style={styles.mediaButtons}>
        {contentType === 'post' ? (
          <TouchableOpacity style={styles.button} onPress={pickImage}>
            <Text style={styles.buttonText}>📷 Pick Image</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.button} onPress={pickVideo}>
            <Text style={styles.buttonText}>🎥 Pick Video</Text>
          </TouchableOpacity>
        )}
      </View>

      {media && (
        <View style={styles.mediaPreview}>
          <Image
            source={{ uri: media.uri }}
            style={styles.previewImage}
          />
          <Text style={styles.mediaInfo}>
            {media.type === 'image' ? '📷 Image' : '🎥 Video'} selected
          </Text>
        </View>
      )}

      <TouchableOpacity
        style={[styles.uploadButton, isUploading && styles.uploadingButton]}
        onPress={handleUploadPost}
        disabled={isUploading || !media}
      >
        <Text style={styles.uploadButtonText}>
          {isUploading ? 'Uploading...' : `Upload ${contentType === 'post' ? 'Post' : 'Reel'}`}
        </Text>
      </TouchableOpacity>
    </View>
  );
};

export default PostUploadScreen;

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    padding: 20, 
    backgroundColor: '#fff'
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 20,
    color: '#333',
  },
  typeSelector: {
    flexDirection: 'row',
    marginBottom: 20,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#ddd',
  },
  typeButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: '#f8f9fa',
    alignItems: 'center',
  },
  activeType: {
    backgroundColor: '#007AFF',
  },
  typeText: {
    fontSize: 16,
    color: '#666',
    fontWeight: '500',
  },
  activeTypeText: {
    color: 'white',
    fontWeight: 'bold',
  },
  input: { 
    borderWidth: 1, 
    borderColor: '#ddd',
    padding: 15, 
    marginBottom: 20,
    borderRadius: 8,
    backgroundColor: '#f8f9fa',
    minHeight: 80,
    textAlignVertical: 'top',
  },
  mediaButtons: {
    marginBottom: 20,
  },
  button: { 
    backgroundColor: '#007AFF', 
    padding: 15, 
    borderRadius: 8, 
    marginBottom: 10,
    alignItems: 'center',
  },
  buttonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  mediaPreview: {
    alignItems: 'center',
    marginBottom: 20,
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#f8f9fa',
  },
  previewImage: {
    width: 200,
    height: 200,
    borderRadius: 8,
    marginBottom: 10,
  },
  mediaInfo: {
    fontSize: 14,
    color: '#666',
    fontWeight: '500',
  },
  uploadButton: {
    backgroundColor: '#28a745',
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 20,
  },
  uploadingButton: {
    backgroundColor: '#6c757d',
  },
  uploadButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
});

