"use client"

import type React from "react"
import { useState, useRef, useEffect } from "react"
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
  SafeAreaView,
  ActivityIndicator,
  Animated,
} from "react-native"
import { LinearGradient } from "expo-linear-gradient"
import * as ImagePicker from "expo-image-picker"
import axios from "axios"
import { API_BASE_URL } from "../config/env"
import AsyncStorage from "@react-native-async-storage/async-storage"

type MediaAsset = {
  uri: string;
  type: string;
  width?: number;
  height?: number;
};

const { width, height } = Dimensions.get("window")
const isTablet = width > 768
const isDesktop = width > 1024

interface PostUploadScreenProps {
  navigation: any
  route: any
}

const PostUploadScreen: React.FC<PostUploadScreenProps> = ({ navigation, route }) => {
  const [description, setDescription] = useState("")
  const [media, setMedia] = useState<MediaAsset | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [contentType, setContentType] = useState<"post" | "reel">("post")
  
  // Animation values for mobile
  const fadeAnim = useRef(new Animated.Value(0)).current
  const slideAnim = useRef(new Animated.Value(30)).current

  useEffect(() => {
    requestPermissions()
    
    // Start animations on mobile
    if (!isDesktop) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 400,
          useNativeDriver: true,
        }),
      ]).start()
    }
  }, [])

  const requestPermissions = async () => {
    if (Platform.OS !== 'web') {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync()
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Please grant camera roll permissions to upload photos.')
      }
    }
  }

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: contentType === 'post' ? ImagePicker.MediaTypeOptions.Images : ImagePicker.MediaTypeOptions.Videos,
      allowsEditing: true,
      aspect: contentType === 'post' ? [1, 1] : undefined,
      quality: 0.8,
    })
    if (!result.canceled && result.assets.length > 0) {
      const asset = result.assets[0]
      setMedia({
        uri: asset.uri,
        type: contentType === 'post' ? 'image' : 'video',
        width: asset.width,
        height: asset.height,
      })
    }
  }

  const takePhoto = async () => {
    if (Platform.OS !== 'web') {
      const { status } = await ImagePicker.requestCameraPermissionsAsync()
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Please grant camera permissions to take photos.')
        return
      }
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: contentType === 'post' ? ImagePicker.MediaTypeOptions.Images : ImagePicker.MediaTypeOptions.Videos,
      allowsEditing: true,
      aspect: contentType === 'post' ? [1, 1] : undefined,
      quality: 0.8,
    })
    if (!result.canceled && result.assets.length > 0) {
      const asset = result.assets[0]
      setMedia({
        uri: asset.uri,
        type: contentType === 'post' ? 'image' : 'video',
        width: asset.width,
        height: asset.height,
      })
    }
  }

  const showMediaOptions = () => {
    if (Platform.OS === 'web') {
      pickImage() // Web only supports gallery
    } else {
      Alert.alert(
        "Select Media",
        `Choose how you'd like to add ${contentType === 'post' ? 'photo' : 'video'}`,
        [
          { text: "Camera", onPress: takePhoto },
          { text: "Gallery", onPress: pickImage },
          { text: "Cancel", style: "cancel" }
        ]
      )
    }
  }

  const handleUploadPost = async () => {
    if (!media) {
      Alert.alert("Error", `Please select ${contentType === 'post' ? 'an image' : 'a video'}.`)
      return
    }

    if (!description.trim()) {
      Alert.alert("Error", "Please enter a caption.")
      return
    }

    try {
      setIsUploading(true)

      const token = await AsyncStorage.getItem("authToken")
      const userRole = await AsyncStorage.getItem("userRole")
      const username = await AsyncStorage.getItem("username")

      if (!token) {
        Alert.alert("Error", "Please login first.")
        return
      }

      const formData = new FormData()
      formData.append("description", description)
      formData.append("caption", description)

      if (username) {
        formData.append("username", username)
      }
      if (userRole) {
        formData.append("userRole", userRole)
      }

      if (media.uri) {
        const fileExtension = media.type === 'image' ? 'jpg' : 'mp4'
        const fileName = `${contentType}_${Date.now()}.${fileExtension}`
        const mimeType = media.type === 'image' ? "image/jpeg" : "video/mp4"

        if (Platform.OS === 'web') {
          const response = await fetch(media.uri)
          const blob = await response.blob()
          const file = new File([blob], fileName, { type: mimeType })
          formData.append(media.type === 'image' ? "image" : "media", file)
        } else {
          formData.append(media.type === 'image' ? "image" : "media", {
            uri: media.uri,
            name: fileName,
            type: mimeType,
          } as any)
        }
      }

      // Use different endpoints for user posts vs turf posts
      const endpoint = userRole === 'owner' ? '/turf/upload-post' : '/user/post/upload'
      const response = await axios.post(`${API_BASE_URL}${endpoint}`, formData, {
        headers: {
          "Content-Type": "multipart/form-data",
          Authorization: `Bearer ${token}`,
        },
        timeout: 30000,
      })

      Alert.alert("Success", `${contentType === 'post' ? 'Post' : 'Reel'} uploaded successfully!`)
      navigation.goBack()
    } catch (err: any) {
      console.error("Upload error:", err.response?.data || err.message)
      const errorMessage = err.response?.data?.error || err.response?.data?.message || `Failed to upload ${contentType}.`
      Alert.alert("Upload Error", errorMessage)
    } finally {
      setIsUploading(false)
    }
  }

  // Render method
  const renderContent = () => {
    if (isDesktop) {
      return (
        <View style={styles.desktopContainer}>
          <View style={styles.desktopContent}>
            <View style={styles.desktopMediaSection}>
              {media ? (
                <Image source={{ uri: media.uri }} style={styles.desktopMediaPreview} />
              ) : (
                <TouchableOpacity style={styles.desktopMediaPlaceholder} onPress={showMediaOptions}>
                  <Text style={styles.desktopMediaIcon}>{contentType === 'post' ? '📷' : '🎥'}</Text>
                  <Text style={styles.desktopMediaText}>Add {contentType === 'post' ? 'Photo' : 'Video'}</Text>
                </TouchableOpacity>
              )}
              {media && (
                <TouchableOpacity style={styles.desktopChangeButton} onPress={showMediaOptions}>
                  <Text style={styles.desktopChangeText}>Change</Text>
                </TouchableOpacity>
              )}
            </View>
            
            <View style={styles.desktopFormSection}>
              {/* Content Type Selector */}
              <View style={styles.desktopTypeSelector}>
                <TouchableOpacity
                  style={[styles.desktopTypeButton, contentType === 'post' && styles.desktopActiveType]}
                  onPress={() => setContentType('post')}
                >
                  <Text style={[styles.desktopTypeText, contentType === 'post' && styles.desktopActiveTypeText]}>
                    📷 Post
                  </Text>
                </TouchableOpacity>
               
                <TouchableOpacity
                  style={[styles.desktopTypeButton, contentType === 'reel' && styles.desktopActiveType]}
                  onPress={() => setContentType('reel')}
                >
                  <Text style={[styles.desktopTypeText, contentType === 'reel' && styles.desktopActiveTypeText]}>
                    🎥 Reel
                  </Text>
                </TouchableOpacity>
              </View>

              <TextInput
                style={styles.desktopCaptionInput}
                placeholder={`Write a ${contentType} caption...`}
                placeholderTextColor="#8e8e93"
                value={description}
                onChangeText={setDescription}
                multiline
                maxLength={2200}
              />
              <Text style={styles.desktopCharacterCount}>{description.length}/2,200</Text>
              
              <View style={styles.desktopOptions}>
                <TouchableOpacity style={styles.desktopOptionItem}>
                  <Text style={styles.desktopOptionIcon}>�</Text>
                  <Text style={styles.desktopOptionText}>Add location</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.desktopOptionItem}>
                  <Text style={styles.desktopOptionIcon}>👥</Text>
                  <Text style={styles.desktopOptionText}>Tag people</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      )
    }

    return (
      <Animated.View
        style={[
          styles.mobileContent,
          {
            opacity: fadeAnim,
            transform: [{ translateY: slideAnim }],
          },
        ]}
      >
        <ScrollView showsVerticalScrollIndicator={false} style={styles.scrollView}>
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

          {/* Media Section */}
          {media ? (
            <View style={styles.mediaPreview}>
              <Image source={{ uri: media.uri }} style={styles.previewImage} />
              <TouchableOpacity style={styles.changeMediaButton} onPress={showMediaOptions}>
                <Text style={styles.changeMediaText}>Change</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity style={styles.mediaSelector} onPress={showMediaOptions}>
              <Text style={styles.mediaSelectorIcon}>{contentType === 'post' ? '📷' : '🎥'}</Text>
              <Text style={styles.mediaSelectorText}>Tap to add {contentType === 'post' ? 'photo' : 'video'}</Text>
            </TouchableOpacity>
          )}

          {/* Caption Input */}
          <View style={styles.captionContainer}>
            <TextInput
              style={styles.captionInput}
              placeholder={`Write a ${contentType} caption...`}
              placeholderTextColor="#8e8e93"
              value={description}
              onChangeText={setDescription}
              multiline
              maxLength={2200}
            />
            <Text style={styles.characterCount}>{description.length}/2,200</Text>
          </View>

          {/* Options */}
          <View style={styles.optionsContainer}>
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
      </Animated.View>
    )
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar 
        barStyle={isDesktop ? "dark-content" : "light-content"} 
        backgroundColor={isDesktop ? "#ffffff" : "#000000"} 
      />
      
      {/* Header */}
      <View style={[styles.header, isDesktop && styles.desktopHeader]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={[styles.backButton, isDesktop && styles.desktopBackButton]}>
            {isDesktop ? "← Back" : "✕"}
          </Text>
        </TouchableOpacity>
        <Text style={[styles.title, isDesktop && styles.desktopTitle]}>
          {isDesktop ? `Create new ${contentType}` : `New ${contentType}`}
        </Text>
        <View style={styles.headerRight}>
          <TouchableOpacity onPress={() => navigation.navigate('OwnerWelcome')} style={styles.homeButton}>
            <Text style={[styles.homeButtonText, isDesktop && styles.desktopHomeButton]}>
              🏠
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleUploadPost}
            disabled={isUploading || !media || !description.trim()}
          style={[
            styles.shareButton, 
            isDesktop && styles.desktopShareButton,
            (!media || isUploading || !description.trim()) && styles.shareButtonDisabled
          ]}
        >
          {isUploading ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <Text style={[
              styles.shareButtonText, 
              isDesktop && styles.desktopShareButtonText,
              (!media || !description.trim()) && styles.shareButtonTextDisabled
            ]}>
              Share
            </Text>
          )}
        </TouchableOpacity>
        </View>
      </View>

      {renderContent()}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: isDesktop ? "#ffffff" : "#000000",
  },
  
  // Header Styles
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: isDesktop ? 1 : 0,
    borderBottomColor: "#efefef",
    backgroundColor: isDesktop ? "#ffffff" : "#000000",
  },
  desktopHeader: {
    paddingVertical: 16,
    paddingHorizontal: 24,
  },
  backButton: {
    fontSize: 24,
    color: "#ffffff",
    fontWeight: "300",
  },
  desktopBackButton: {
    fontSize: 16,
    color: "#262626",
    fontWeight: "500",
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  homeButton: {
    padding: 5,
  },
  homeButtonText: {
    fontSize: 20,
    color: "#ffffff",
  },
  desktopHomeButton: {
    fontSize: 18,
    color: "#262626",
  },
  title: {
    fontSize: 18,
    fontWeight: "600",
    color: isDesktop ? "#262626" : "#ffffff",
  },
  desktopTitle: {
    fontSize: 20,
    color: "#262626",
  },
  shareButton: {
    backgroundColor: "#0095f6",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
    minWidth: 60,
    alignItems: "center",
  },
  desktopShareButton: {
    backgroundColor: "#0095f6",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  shareButtonDisabled: {
    backgroundColor: "rgba(0, 149, 246, 0.3)",
  },
  shareButtonText: {
    color: "#ffffff",
    fontWeight: "600",
    fontSize: 14,
  },
  desktopShareButtonText: {
    fontSize: 16,
  },
  shareButtonTextDisabled: {
    opacity: 0.6,
  },

  // Mobile Content
  mobileContent: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },

  // Content Type Selector Styles
  typeSelector: {
    flexDirection: "row",
    margin: 16,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#1c1c1e",
  },
  typeButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: "center",
    backgroundColor: "#1c1c1e",
  },
  activeType: {
    backgroundColor: "#0095f6",
  },
  typeText: {
    fontSize: 16,
    color: "#8e8e93",
    fontWeight: "500",
  },
  activeTypeText: {
    color: "#ffffff",
    fontWeight: "600",
  },

  // Desktop Layout
  desktopContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#fafafa",
  },
  desktopContent: {
    flexDirection: "row",
    backgroundColor: "#ffffff",
    borderRadius: 12,
    overflow: "hidden",
    maxWidth: 900,
    width: "90%",
    minHeight: 500,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 5,
  },
  desktopMediaSection: {
    flex: 1,
    backgroundColor: "#000000",
    position: "relative",
  },
  desktopMediaPreview: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },
  desktopMediaPlaceholder: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f8f9fa",
  },
  desktopMediaIcon: {
    fontSize: 48,
    marginBottom: 16,
    opacity: 0.6,
  },
  desktopMediaText: {
    fontSize: 16,
    color: "#8e8e93",
    fontWeight: "500",
  },
  desktopChangeButton: {
    position: "absolute",
    top: 16,
    right: 16,
    backgroundColor: "rgba(0, 0, 0, 0.8)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  desktopChangeText: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "500",
  },
  desktopFormSection: {
    width: 340,
    padding: 24,
  },
  desktopTypeSelector: {
    flexDirection: "row",
    marginBottom: 20,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#f8f9fa",
    borderWidth: 1,
    borderColor: "#efefef",
  },
  desktopTypeButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: "center",
    backgroundColor: "#f8f9fa",
  },
  desktopActiveType: {
    backgroundColor: "#0095f6",
  },
  desktopTypeText: {
    fontSize: 16,
    color: "#8e8e93",
    fontWeight: "500",
  },
  desktopActiveTypeText: {
    color: "#ffffff",
    fontWeight: "600",
  },
  desktopCaptionInput: {
    fontSize: 16,
    color: "#262626",
    lineHeight: 24,
    minHeight: 120,
    textAlignVertical: "top",
    borderWidth: 0,
    outlineWidth: 0,
  },
  desktopCharacterCount: {
    textAlign: "right",
    color: "#8e8e93",
    fontSize: 12,
    marginTop: 8,
  },
  desktopOptions: {
    marginTop: 32,
  },
  desktopOptionItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#efefef",
  },
  desktopOptionIcon: {
    fontSize: 16,
    marginRight: 12,
  },
  desktopOptionText: {
    fontSize: 16,
    color: "#262626",
  },

  // Media Styles
  mediaPreview: {
    margin: 16,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#1c1c1e",
    position: "relative",
  },
  previewImage: {
    width: "100%",
    height: isTablet ? 400 : 300,
    backgroundColor: "#000000",
  },
  changeMediaButton: {
    position: "absolute",
    top: 12,
    right: 12,
    backgroundColor: "rgba(0, 0, 0, 0.8)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  changeMediaText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "500",
  },
  mediaSelector: {
    margin: 16,
    height: isTablet ? 400 : 300,
    backgroundColor: "#1c1c1e",
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#2c2c2e",
    borderStyle: "dashed",
  },
  mediaSelectorIcon: {
    fontSize: 48,
    marginBottom: 12,
    opacity: 0.6,
  },
  mediaSelectorText: {
    fontSize: 16,
    color: "#8e8e93",
    fontWeight: "500",
  },

  // Caption Styles
  captionContainer: {
    margin: 16,
    marginTop: 0,
  },
  captionInput: {
    backgroundColor: "#1c1c1e",
    borderRadius: 12,
    padding: 16,
    color: "#ffffff",
    fontSize: 16,
    minHeight: 100,
    textAlignVertical: "top",
    borderWidth: 1,
    borderColor: "#2c2c2e",
  },
  characterCount: {
    textAlign: "right",
    color: "#8e8e93",
    fontSize: 12,
    marginTop: 8,
  },

  // Options Styles
  optionsContainer: {
    margin: 16,
    marginTop: 8,
  },
  optionItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
    paddingHorizontal: 16,
    backgroundColor: "#1c1c1e",
    borderRadius: 12,
    marginBottom: 8,
  },
  optionIcon: {
    fontSize: 18,
    marginRight: 12,
  },
  optionText: {
    flex: 1,
    fontSize: 16,
    color: "#ffffff",
    fontWeight: "500",
  },
  optionArrow: {
    fontSize: 18,
    color: "#8e8e93",
    fontWeight: "300",
  },
})

export default PostUploadScreen
