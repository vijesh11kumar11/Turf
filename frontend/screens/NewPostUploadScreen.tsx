"use client"

import React, { useState, useEffect } from "react"
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  Image,
  Alert,
  Dimensions,
  StatusBar,
  ScrollView,
  Platform,
  KeyboardAvoidingView,
  SafeAreaView,
  ActivityIndicator,
} from "react-native"
import * as ImagePicker from "expo-image-picker"
import axios from "axios"
import { API_BASE_URL } from "../config/env"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { useNavigation } from "@react-navigation/native"
import type { NativeStackNavigationProp } from "@react-navigation/native-stack"
import type { RootStackParamList } from "../types/navigation"

const { width, height } = Dimensions.get("window")
const isTablet = width > 768
const isDesktop = width > 1024

type NavigationProp = NativeStackNavigationProp<RootStackParamList, "PostUpload">

const InstagramLikePostUpload = () => {
  const navigation = useNavigation<NavigationProp>()
  const [caption, setCaption] = useState("")
  const [media, setMedia] = useState<any>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [username, setUsername] = useState("")

  useEffect(() => {
    requestPermissions()
    loadUserData()
  }, [])

  const loadUserData = async () => {
    const storedUsername = await AsyncStorage.getItem("username")
    setUsername(storedUsername || "")
  }

  const requestPermissions = async () => {
    if (Platform.OS !== 'web') {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync()
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Please grant camera roll permissions to upload photos.')
      }
    }
  }

  const pickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        allowsMultipleSelection: false,
      })

      if (!result.canceled && result.assets.length > 0) {
        setMedia(result.assets[0])
      }
    } catch (error) {
      console.error('Error picking image:', error)
      Alert.alert('Error', 'Failed to pick image')
    }
  }

  const takePhoto = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync()
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Please grant camera permissions to take photos.')
        return
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      })

      if (!result.canceled && result.assets.length > 0) {
        setMedia(result.assets[0])
      }
    } catch (error) {
      console.error('Error taking photo:', error)
      Alert.alert('Error', 'Failed to take photo')
    }
  }

  const showImagePicker = () => {
    if (Platform.OS === 'web') {
      pickImage()
    } else {
      Alert.alert(
        "Select Image",
        "Choose an option",
        [
          { text: "Camera", onPress: takePhoto },
          { text: "Gallery", onPress: pickImage },
          { text: "Cancel", style: "cancel" }
        ]
      )
    }
  }

  const uploadPost = async () => {
    if (!media) {
      Alert.alert('Error', 'Please select an image first')
      return
    }

    if (!caption.trim()) {
      Alert.alert('Error', 'Please add a caption')
      return
    }

    setIsUploading(true)

    try {
      const token = await AsyncStorage.getItem("authToken")
      const userRole = await AsyncStorage.getItem("userRole")

      if (!token) {
        Alert.alert("Error", "Please login first.")
        return
      }

      const formData = new FormData()
      formData.append("caption", caption)

      // Handle media upload with platform-specific logic
      const fileExtension = "jpg"
      const fileName = `post_${Date.now()}.${fileExtension}`
      const mimeType = "image/jpeg"

      if (Platform.OS === 'web') {
        // For web, fetch the blob and create proper File object
        const response = await fetch(media.uri)
        const blob = await response.blob()
        const file = new File([blob], fileName, { type: mimeType })
        formData.append("image", file)
      } else {
        // For React Native (iOS/Android)
        formData.append("image", {
          uri: media.uri,
          name: fileName,
          type: mimeType,
        } as any)
      }

      const response = await axios.post(`${API_BASE_URL}/user/post/upload`, formData, {
        headers: {
          "Content-Type": "multipart/form-data",
          Authorization: `Bearer ${token}`,
        },
      })

      if (response.data.success) {
        Alert.alert("Success", "Post uploaded successfully!", [
          { text: "OK", onPress: () => navigation.goBack() }
        ])
        setMedia(null)
        setCaption("")
      }
    } catch (error: any) {
      console.error("Upload error:", error)
      Alert.alert("Error", error.response?.data?.error || "Failed to upload post")
    } finally {
      setIsUploading(false)
    }
  }

  const handleBack = () => {
    if (media || caption) {
      Alert.alert(
        "Discard post?",
        "If you go back now, you'll lose your post.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Discard", style: "destructive", onPress: () => navigation.goBack() }
        ]
      )
    } else {
      navigation.goBack()
    }
  }

  const containerStyle = isDesktop ? styles.desktopContainer : styles.mobileContainer

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
      
      {/* Header */}
      <View style={[styles.header, isDesktop && styles.desktopHeader]}>
        <TouchableOpacity onPress={handleBack} style={styles.headerButton}>
          <Text style={styles.headerButtonText}>←</Text>
        </TouchableOpacity>
        
        <Text style={styles.headerTitle}>New Post</Text>
        
        <TouchableOpacity 
          onPress={uploadPost} 
          style={[styles.shareButton, (!media || !caption.trim() || isUploading) && styles.shareButtonDisabled]}
          disabled={!media || !caption.trim() || isUploading}
        >
          {isUploading ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <Text style={styles.shareButtonText}>Share</Text>
          )}
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView 
        style={styles.content} 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView 
          style={styles.scrollView} 
          contentContainerStyle={containerStyle}
          showsVerticalScrollIndicator={false}
        >
          {/* Image Selection/Preview */}
          {media ? (
            <View style={styles.imageContainer}>
              <Image source={{ uri: media.uri }} style={styles.selectedImage} />
              <TouchableOpacity style={styles.changeImageButton} onPress={showImagePicker}>
                <Text style={styles.changeImageText}>Change Photo</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity style={styles.imagePlaceholder} onPress={showImagePicker}>
              <View style={styles.imagePlaceholderContent}>
                <Text style={styles.imagePlaceholderIcon}>📷</Text>
                <Text style={styles.imagePlaceholderText}>Tap to add photo</Text>
                <Text style={styles.imagePlaceholderSubtext}>
                  {Platform.OS === 'web' ? 'Choose from gallery' : 'Camera or Gallery'}
                </Text>
              </View>
            </TouchableOpacity>
          )}

          {/* Caption Input */}
          <View style={styles.captionSection}>
            <View style={styles.userInfo}>
              <View style={styles.userAvatar}>
                <Text style={styles.userAvatarText}>{username?.[0]?.toUpperCase() || "U"}</Text>
              </View>
              <Text style={styles.username}>{username || "User"}</Text>
            </View>
            
            <TextInput
              style={styles.captionInput}
              placeholder="Write a caption..."
              placeholderTextColor="#8e8e93"
              value={caption}
              onChangeText={setCaption}
              multiline
              maxLength={500}
              textAlignVertical="top"
            />
            
            <Text style={styles.characterCount}>{caption.length}/500</Text>
          </View>

          {/* Additional Options */}
          <View style={styles.optionsSection}>
            <TouchableOpacity style={styles.optionItem}>
              <Text style={styles.optionIcon}>📍</Text>
              <Text style={styles.optionText}>Add location</Text>
              <Text style={styles.optionArrow}>›</Text>
            </TouchableOpacity>
            
            <TouchableOpacity style={styles.optionItem}>
              <Text style={styles.optionIcon}>👥</Text>
              <Text style={styles.optionText}>Tag people</Text>
              <Text style={styles.optionArrow}>›</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#efefef",
  },
  desktopHeader: {
    paddingHorizontal: 24,
  },
  headerButton: {
    padding: 8,
    minWidth: 44,
  },
  headerButtonText: {
    fontSize: 24,
    color: "#262626",
    fontWeight: "400",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#262626",
  },
  shareButton: {
    backgroundColor: "#3797f0",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
    minWidth: 60,
    alignItems: "center",
  },
  shareButtonDisabled: {
    backgroundColor: "#c7c7cc",
  },
  shareButtonText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "600",
  },
  content: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  mobileContainer: {
    padding: 16,
  },
  desktopContainer: {
    padding: 24,
    maxWidth: 600,
    alignSelf: "center",
  },
  imageContainer: {
    position: "relative",
    marginBottom: 24,
  },
  selectedImage: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 12,
    backgroundColor: "#f6f6f6",
  },
  changeImageButton: {
    position: "absolute",
    top: 12,
    right: 12,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  changeImageText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "500",
  },
  imagePlaceholder: {
    aspectRatio: 1,
    backgroundColor: "#f6f6f6",
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#efefef",
    borderStyle: "dashed",
    marginBottom: 24,
    justifyContent: "center",
    alignItems: "center",
  },
  imagePlaceholderContent: {
    alignItems: "center",
  },
  imagePlaceholderIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  imagePlaceholderText: {
    fontSize: 18,
    fontWeight: "600",
    color: "#262626",
    marginBottom: 4,
  },
  imagePlaceholderSubtext: {
    fontSize: 14,
    color: "#8e8e93",
  },
  captionSection: {
    marginBottom: 24,
  },
  userInfo: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  userAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#3797f0",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  userAvatarText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "600",
  },
  username: {
    fontSize: 14,
    fontWeight: "600",
    color: "#262626",
  },
  captionInput: {
    fontSize: 16,
    color: "#262626",
    minHeight: 100,
    textAlignVertical: "top",
    paddingVertical: 12,
  },
  characterCount: {
    fontSize: 12,
    color: "#8e8e93",
    textAlign: "right",
    marginTop: 4,
  },
  optionsSection: {
    borderTopWidth: 1,
    borderTopColor: "#efefef",
    paddingTop: 16,
  },
  optionItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#efefef",
  },
  optionIcon: {
    fontSize: 20,
    marginRight: 12,
    width: 24,
    textAlign: "center",
  },
  optionText: {
    flex: 1,
    fontSize: 16,
    color: "#262626",
  },
  optionArrow: {
    fontSize: 18,
    color: "#c7c7cc",
  },
})

export default InstagramLikePostUpload
