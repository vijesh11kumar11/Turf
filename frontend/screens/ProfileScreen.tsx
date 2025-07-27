import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Button, StyleSheet, Image, Alert, TouchableOpacity, ScrollView } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../config/env';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types/navigation';
import PostUploadModal from './PostUploadModal';
import PostGrid from './PostGrid';

type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'Profile'>;

const ProfileScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [profilePhoto, setProfilePhoto] = useState('');
  const [newProfilePhoto, setNewProfilePhoto] = useState<any>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [showPostUpload, setShowPostUpload] = useState(false);

  // Fetch the profile data from AsyncStorage
  useEffect(() => {
    const fetchProfileData = async () => {
      try {
        const storedUsername = await AsyncStorage.getItem('username');
        const storedBio = await AsyncStorage.getItem('bio');
        const storedProfilePhoto = await AsyncStorage.getItem('profilePhoto');

        console.log('ProfileScreen - Loading stored data:');
        console.log('Username:', storedUsername);
        console.log('Bio:', storedBio);
        console.log('Profile Photo:', storedProfilePhoto);

        setUsername(storedUsername || '');
        setBio(storedBio || '');
        // Use stored photo or fallback to SVG placeholder
        setProfilePhoto(storedProfilePhoto || 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTIwIiBoZWlnaHQ9IjEyMCIgdmlld0JveD0iMCAwIDEyMCAxMjAiIGZpbGw9Im5vbmUiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+CjxyZWN0IHdpZHRoPSIxMjAiIGhlaWdodD0iMTIwIiBmaWxsPSIjRjBGMEYwIi8+CjxjaXJjbGUgY3g9IjYwIiBjeT0iNDUiIHI9IjIwIiBmaWxsPSIjQ0NDIi8+CjxwYXRoIGQ9Ik0yMCA5NUMyMCA4MCAzNSA3MCA2MCA3MEM4NSA3MCAxMDAgODAgMTAwIDk1IiBzdHJva2U9IiNDQ0MiIHN0cm9rZS13aWR0aD0iNCIgZmlsbD0ibm9uZSIvPgo8L3N2Zz4=');
      } catch (error) {
        console.error('Error loading profile data:', error);
      }
    };

    fetchProfileData();
  }, []);

  // Handle profile photo selection (using ImagePicker)
  const pickProfilePhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets.length > 0) {
      const selected = result.assets[0];
      setNewProfilePhoto(selected);
      // DON'T immediately update the UI - wait for successful upload
      Alert.alert('Photo Selected', 'Photo selected! Click "Update Profile" to save changes.');
    }
  };

  // Handle profile update (bio and profile photo)
  const handleUpdateProfile = async () => {
    // Allow empty bio - no validation needed
    try {
      setIsUploading(true);

      const token = await AsyncStorage.getItem('authToken');
      if (!token) {
        return Alert.alert('Error', 'Please log in first');
      }

      const formData = new FormData();
      formData.append('bio', bio || ''); // Allow empty bio

      // If new profile photo is selected, append it to form data
      if (newProfilePhoto) {
        // For React Native Web, we need to create a File object
        try {
          const response = await fetch(newProfilePhoto.uri);
          const blob = await response.blob();
          const fileName = newProfilePhoto.fileName || newProfilePhoto.uri.split('/').pop() || 'profile.jpg';
          
          // Use the blob's type (detected from actual file) instead of relying on ImagePicker
          const fileType = blob.type || 'image/jpeg';
          const file = new File([blob], fileName, { type: fileType });
          
          formData.append('profilePhoto', file);
          console.log('Adding profile photo to FormData:', {
            fileName: fileName,
            pickerType: newProfilePhoto.type,
            blobType: blob.type,
            finalType: fileType,
            size: blob.size
          });
        } catch (fileError) {
          console.error('Error creating file for upload:', fileError);
          Alert.alert('Error', 'Failed to prepare image for upload');
          return;
        }
      }

      const res = await axios.patch(`${API_BASE_URL}/user/update-profile`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          Authorization: `Bearer ${token}`,
        },
      });

      console.log('Profile update response:', res.data);
      console.log('Response success:', res.data.success);
      console.log('Response user:', res.data.user);
      console.log('Response user profilePhoto:', res.data.user?.profilePhoto);
      console.log('Response user bio:', res.data.user?.bio);

      const { profilePhoto: updatedProfilePhoto, bio: updatedBio } = res.data.user;

      // Update bio immediately
      setBio(updatedBio || '');
      await AsyncStorage.setItem('bio', updatedBio || '');
      
      // Handle profile photo update
      if (updatedProfilePhoto) {
        // Make sure to save the full URL for the profile photo
        const fullPhotoUrl = updatedProfilePhoto.startsWith('http') 
          ? updatedProfilePhoto 
          : `${API_BASE_URL}${updatedProfilePhoto}`;
        
        console.log('Saving profile photo URL:', fullPhotoUrl);
        await AsyncStorage.setItem('profilePhoto', fullPhotoUrl);
        setProfilePhoto(fullPhotoUrl); // Update the local state immediately
        setNewProfilePhoto(null); // Clear the new photo state IMMEDIATELY after setting the new URL
      } else {
        // If no new photo was uploaded, just clear the newProfilePhoto state
        setNewProfilePhoto(null);
      }

      console.log('Profile data saved to AsyncStorage');
      Alert.alert('Success', 'Profile updated successfully!');
    } catch (err: any) {
      console.error('Error updating profile:', err);
      console.error('Error response:', err.response?.data);
      
      // If there was an error and we had selected a new photo, revert the UI
      if (newProfilePhoto) {
        const storedPhoto = await AsyncStorage.getItem('profilePhoto');
        setProfilePhoto(storedPhoto || 'https://via.placeholder.com/120');
      }
      
      Alert.alert('Error', err.response?.data?.error || 'Failed to update profile');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
      {/* Navigation buttons */}
      <View style={styles.navigationButtons}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.buttonText}>← Back</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => navigation.navigate('Welcome')} style={styles.homeButton}>
          <Text style={styles.buttonText}>🏠 Home</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.title}>Edit Profile</Text>

      {/* Show profile photo in circular format */}
      <View style={styles.profileImageContainer}>
        <Image 
          source={{ uri: newProfilePhoto ? newProfilePhoto.uri : (profilePhoto || 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTIwIiBoZWlnaHQ9IjEyMCIgdmlld0JveD0iMCAwIDEyMCAxMjAiIGZpbGw9Im5vbmUiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+CjxyZWN0IHdpZHRoPSIxMjAiIGhlaWdodD0iMTIwIiBmaWxsPSIjRjBGMEYwIi8+CjxjaXJjbGUgY3g9IjYwIiBjeT0iNDUiIHI9IjIwIiBmaWxsPSIjQ0NDIi8+CjxwYXRoIGQ9Ik0yMCA5NUMyMCA4MCAzNSA3MCA2MCA3MEM4NSA3MCAxMDAgODAgMTAwIDk1IiBzdHJva2U9IiNDQ0MiIHN0cm9rZS13aWR0aD0iNCIgZmlsbD0ibm9uZSIvPgo8L3N2Zz4=') }} 
          style={styles.profileImage} 
        />
        {newProfilePhoto && (
          <View style={styles.newPhotoIndicator}>
            <Text style={styles.newPhotoText}>New photo selected!</Text>
          </View>
        )}
      </View>

      <TouchableOpacity onPress={pickProfilePhoto} style={styles.changePhotoButton}>
        <Text style={styles.changePhotoText}>
          {newProfilePhoto ? 'Change Selected Photo' : 'Change Profile Photo'}
        </Text>
      </TouchableOpacity>

      <TextInput
        style={styles.input}
        value={bio}
        onChangeText={setBio}
        placeholder="Write something about yourself (optional)"
        multiline
        maxLength={200}
      />
      <Text style={styles.bioCounter}>{bio.length}/200 characters</Text>

      <Button
        title={isUploading ? 'Updating Profile...' : 'Update Profile'}
        onPress={handleUpdateProfile}
        disabled={isUploading}
      />

      {/* Post Upload Section */}
      <View style={styles.postSection}>
        <TouchableOpacity 
          onPress={() => setShowPostUpload(!showPostUpload)} 
          style={styles.postToggleButton}
        >
          <Text style={styles.postToggleText}>
            {showPostUpload ? '− Hide Post Upload' : '+ Add New Post'}
          </Text>
        </TouchableOpacity>
        
        {showPostUpload && <PostUploadModal />}
      </View>

      {/* Posts Grid */}
      <View style={styles.postsGridSection}>
        <Text style={styles.postsTitle}>My Posts</Text>
        <PostGrid />
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: '#fff' },
  navigationButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  backButton: {
    backgroundColor: '#6c757d',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 5,
  },
  homeButton: {
    backgroundColor: '#28a745',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 5,
  },
  buttonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  title: { fontSize: 24, fontWeight: 'bold', textAlign: 'center', marginBottom: 20 },
  profileImageContainer: { 
    alignSelf: 'center', 
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  profileImage: { 
    width: 120, 
    height: 120, 
    borderRadius: 60, 
    borderWidth: 2, 
    borderColor: '#007AFF' 
  },
  newPhotoIndicator: {
    position: 'absolute',
    bottom: -10,
    alignSelf: 'center',
    backgroundColor: '#4CAF50',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  newPhotoText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  changePhotoButton: { marginBottom: 20, backgroundColor: '#007AFF', padding: 10, borderRadius: 5 },
  changePhotoText: { color: '#fff', textAlign: 'center' },
  input: { borderWidth: 1, borderColor: '#ccc', padding: 10, marginBottom: 10, borderRadius: 5, minHeight: 80, textAlignVertical: 'top' },
  bioCounter: { fontSize: 12, color: '#666', textAlign: 'right', marginBottom: 20 },
  postSection: {
    marginTop: 30,
    marginBottom: 20,
  },
  postToggleButton: {
    backgroundColor: '#FF6B6B',
    padding: 12,
    borderRadius: 8,
    marginBottom: 10,
  },
  postToggleText: {
    color: '#fff',
    textAlign: 'center',
    fontWeight: 'bold',
    fontSize: 16,
  },
  postsGridSection: {
    marginTop: 20,
    marginBottom: 20,
  },
  postsTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 10,
    textAlign: 'center',
  },
});

export default ProfileScreen;
