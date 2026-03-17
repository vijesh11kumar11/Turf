"use client"

import { useState, useEffect, useRef } from "react"
import { Animated, Easing } from 'react-native'
import {
  View,
  TextInput,
  StyleSheet,
  Text,
  Alert,
  TouchableOpacity,
  Dimensions,
  StatusBar,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ImageBackground,
  Image,
} from "react-native"
import { LinearGradient } from "expo-linear-gradient"
import api from "../services/api"
import { useNavigation, useRoute } from "@react-navigation/native"
import type { NativeStackNavigationProp } from "@react-navigation/native-stack"
import type { RouteProp } from "@react-navigation/native"
import type { RootStackParamList } from "../types/navigation"
import { API_BASE_URL } from "../config/env"
import resolveMediaUrl from "../utils/media"
import AsyncStorage from "@react-native-async-storage/async-storage"

const { width, height } = Dimensions.get("window")
const isTablet = width > 768
const isDesktop = width > 1024

type LoginScreenNavProp = NativeStackNavigationProp<RootStackParamList, "Login">
type LoginScreenRouteProp = RouteProp<RootStackParamList, "Login">

const SafeLoginScreen = () => {
  const [phone, setPhone] = useState("")
  const [username, setUsername] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [isRegistering, setIsRegistering] = useState(false)
  const [usernameError, setUsernameError] = useState("")
  const [usernameSuggestions, setUsernameSuggestions] = useState<string[]>([])
  const [loginInput, setLoginInput] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [isCheckingUsername, setIsCheckingUsername] = useState(false)
  const [usernameAvailable, setUsernameAvailable] = useState(false)

  // debounce ref
  const usernameCheckTimeout = useRef<NodeJS.Timeout | null>(null)
  const lastCheckedUsername = useRef("")
  const spinAnim = useRef(new Animated.Value(0)).current

  useEffect(() => {
    if (isCheckingUsername) {
      // Start infinite spin
      Animated.loop(
        Animated.timing(spinAnim, {
          toValue: 1,
          duration: 800,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      ).start()
    } else {
      // Reset animation value when not checking
      spinAnim.stopAnimation(() => {
        spinAnim.setValue(0)
      })
    }
  }, [isCheckingUsername, spinAnim])

  const spinStyle = {
    transform: [
      {
        rotate: spinAnim.interpolate({
          inputRange: [0, 1],
          outputRange: ['0deg', '360deg']
        })
      }
    ]
  }

  const navigation = useNavigation<LoginScreenNavProp>()
  const route = useRoute<LoginScreenRouteProp>()

  // Safe access to route params
  const role = route.params?.role || "user"
  
  // Set initial registration state based on route params
  useEffect(() => {
    if (route.params?.isRegistering) {
      setIsRegistering(true)
    }
  }, [route.params?.isRegistering])

  const handleUsernameChange = (text: string) => {
    setUsername(text)
    setUsernameError("")
    setUsernameAvailable(false)
    setUsernameSuggestions([])

    if (usernameCheckTimeout.current) {
      clearTimeout(usernameCheckTimeout.current)
    }

    if (!text) {
      setIsCheckingUsername(false)
      return
    }

    // basic client validation (optional)
    if (!/^[a-zA-Z0-9_\.]{3,20}$/.test(text)) {
      setUsernameError("3-20 chars: letters, numbers, _ or .")
      return
    }

    setIsCheckingUsername(true)
    usernameCheckTimeout.current = setTimeout(async () => {
      // skip duplicate check
      if (lastCheckedUsername.current === text) {
        setIsCheckingUsername(false)
        return
      }
      lastCheckedUsername.current = text
      try {
        const response = await api.get(`/auth/check-username/${text}`)
        setIsCheckingUsername(false)
        setUsernameError("")
        setUsernameAvailable(true)
        const suggestions = response.data?.suggestions
        if (Array.isArray(suggestions) && suggestions.length) {
          const filtered = suggestions.filter(s => s !== text).slice(0, 6)
          setUsernameSuggestions(filtered)
          if (filtered.length) {
            try { await AsyncStorage.setItem('lastUsernameSuggestions', JSON.stringify(filtered)) } catch {}
          }
        }
      } catch (err: any) {
        setIsCheckingUsername(false)
        setUsernameAvailable(false)
        setUsernameError("Username already taken")
        const suggestions = err?.response?.data?.suggestions
        if (Array.isArray(suggestions) && suggestions.length) {
          const filtered = suggestions.filter(s => s !== text).slice(0, 6)
          setUsernameSuggestions(filtered)
          try { await AsyncStorage.setItem('lastUsernameSuggestions', JSON.stringify(filtered)) } catch {}
        } else {
          // offline / network fallback: try cached
          try {
            const cached = await AsyncStorage.getItem('lastUsernameSuggestions')
            if (cached) {
              const parsed = JSON.parse(cached)
              if (Array.isArray(parsed) && parsed.length) {
                setUsernameSuggestions(parsed.slice(0,6))
              }
            }
          } catch {}
        }
      }
    }, 300)
  }

  const handleSendOtp = async () => {
    if (!phone || !username || !email || !password || !confirmPassword) {
      return Alert.alert("Error", "All fields are required")
    }
    if (password !== confirmPassword) {
      return Alert.alert("Error", "Passwords do not match")
    }
    if (usernameError) {
      return Alert.alert("Error", "Please choose a valid username")
    }

    try {
      setIsLoading(true)

      // Pre-check if email is already registered
      try {
        const emailCheck = await api.get(`/auth/check-email/${encodeURIComponent(email)}`)
        if (emailCheck.data && !emailCheck.data.available) {
          setIsLoading(false)
          return Alert.alert("Email Taken", "This email is already registered. Try logging in instead.")
        }
      } catch (emailErr: any) {
        if (emailErr.response?.status === 400) {
          setIsLoading(false)
          return Alert.alert("Email Taken", emailErr.response?.data?.error || "This email is already registered.")
        }
      }

  const response = await api.post(`/auth/send-otp`, { phone })
      navigation.navigate("Otp", {
        phone,
        role,
        username,
        email,
        password,
        confirmPassword,
  // gst removed from signup (collected later in owner profile setup)
      })
    } catch (err: any) {
      const errorMessage = err?.response?.data?.error || "Failed to send OTP"
      Alert.alert("Error", errorMessage)
    } finally {
      setIsLoading(false)
    }
  }

  const handleLogin = async () => {
    if (!loginInput) {
      return Alert.alert("Error", "Please provide phone number or username")
    }
    if (!password) {
      return Alert.alert("Error", "Password is required")
    }

    try {
      setIsLoading(true)
      const isPhoneNumber = /^\d+$/.test(loginInput)
      const loginData = {
        password,
        ...(isPhoneNumber ? { phone: loginInput } : { username: loginInput }),
      }

  const response = await api.post(`/auth/login`, loginData)
      const token = response.data.token
      const userInfo = response.data.user

      await AsyncStorage.setItem("authToken", token)
      await AsyncStorage.setItem("userPhone", userInfo.phone)
      await AsyncStorage.setItem("userRole", userInfo.role)
      await AsyncStorage.setItem("username", userInfo.username)

      console.log("LoginScreen - Saved auth data:", {
        token: token ? "exists" : "null",
        phone: userInfo.phone,
        role: userInfo.role,
        username: userInfo.username,
      })

      try {
        const profileResponse = await api.get(`/user/profile`)

        if (profileResponse.data.success) {
          const { bio, profilePhoto } = profileResponse.data.user

          await AsyncStorage.setItem("bio", bio || "")
          if (profilePhoto) {
            const fullPhotoUrl = resolveMediaUrl(profilePhoto) || profilePhoto
            await AsyncStorage.setItem("profilePhoto", fullPhotoUrl)
          }

          console.log("LoginScreen - Fetched and saved profile data:", {
            bio: bio || "empty",
            profilePhoto: profilePhoto || "empty",
          })
        }
      } catch (profileErr: any) {
        console.log(
          "LoginScreen - Could not fetch profile data:",
          profileErr.response?.data?.error || profileErr.message,
        )
      }

      navigation.reset({ index: 0, routes: [{ name: "Welcome" }] })
    } catch (err: any) {
      const status = err.response?.status
      const msg = err.response?.data?.error || "Failed to login"
      if (status === 401) {
        Alert.alert("Login Failed", "Invalid username/phone or password. If you don't have an account, tap 'Join Now' to register.")
      } else if (status === 429) {
        Alert.alert("Too Many Attempts", msg)
      } else {
        Alert.alert("Error", msg)
      }
    } finally {
      setIsLoading(false)
    }
  }

  // Safe navigation back (only for desktop/web)
  const handleGoBack = () => {
    if (isDesktop && navigation.canGoBack()) {
      navigation.goBack()
    } else if (isDesktop) {
      navigation.navigate("RoleSelect")
    }
    // For mobile, rely on native back button
  }

  const containerStyle = isDesktop
    ? styles.desktopContainer
    : isTablet
      ? styles.tabletContainer
      : styles.mobileContainer

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      
      {/* Background Gradient */}
      <LinearGradient
        colors={['#1e3c72', '#2a5298', '#3498db']}
        style={styles.backgroundGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        {/* Sports Pattern Overlay */}
        <View style={styles.patternOverlay}>
          <View style={[styles.sportEmojiContainer, { top: '10%', left: '10%' }]}>
            <Text style={styles.sportEmoji}>⚽</Text>
          </View>
          <View style={[styles.sportEmojiContainer, { top: '20%', right: '15%' }]}>
            <Text style={styles.sportEmoji}>🏀</Text>
          </View>
          <View style={[styles.sportEmojiContainer, { top: '40%', left: '5%' }]}>
            <Text style={styles.sportEmoji}>🎾</Text>
          </View>
          <View style={[styles.sportEmojiContainer, { top: '60%', right: '10%' }]}>
            <Text style={styles.sportEmoji}>🏈</Text>
          </View>
          <View style={[styles.sportEmojiContainer, { top: '75%', left: '20%' }]}>
            <Text style={styles.sportEmoji}>🏐</Text>
          </View>
          <View style={[styles.sportEmojiContainer, { top: '85%', right: '20%' }]}>
            <Text style={styles.sportEmoji}>🏓</Text>
          </View>
        </View>

        <KeyboardAvoidingView 
          behavior={Platform.OS === "ios" ? "padding" : "height"} 
          style={styles.keyboardView}
        >
          <ScrollView 
            contentContainerStyle={[styles.scrollContainer, containerStyle]}
            showsVerticalScrollIndicator={false}
            style={styles.scrollView}
          >
            {/* Header */}
            <View style={[
              styles.header, 
              isDesktop && { marginBottom: 60 },
              isTablet && !isDesktop && { marginBottom: 50 }
            ]}>
              {isDesktop && (
                <TouchableOpacity onPress={handleGoBack} style={styles.backButton}>
                  <Text style={styles.backButtonText}>← Back</Text>
                </TouchableOpacity>
              )}

              {/* Logo/App Name */}
              <View style={styles.logoContainer}>
                <View style={styles.logoCircle}>
                  <Text style={styles.logoText}>⚽</Text>
                </View>
                <Text style={styles.appName}>TurfBook</Text>
              </View>

              <Text style={[styles.title, isDesktop && styles.desktopTitle]}>
                {isRegistering ? "Join the Game" : "Welcome Back"}
              </Text>
              <Text style={[styles.subtitle, isDesktop && styles.desktopSubtitle]}>
                {isRegistering
                  ? `Sign up as ${role === "owner" ? "Turf Owner" : "Player"}`
                  : "Continue your sports journey"}
              </Text>
            </View>

            {/* Form Container */}
            <View style={[styles.formContainer, isDesktop && styles.desktopFormContainer]}>
              {isRegistering ? (
                <>
                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>Phone Number</Text>
                    <View style={styles.inputContainer}>
                      <TextInput
                        style={styles.input}
                        placeholder="Phone number"
                        placeholderTextColor="#8e8e93"
                        keyboardType="phone-pad"
                        value={phone}
                        onChangeText={setPhone}
                      />
                    </View>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>Username</Text>
                    <View style={[styles.inputContainer, usernameError && styles.inputError]}>
                      <TextInput
                        style={styles.input}
                        placeholder="Username"
                        placeholderTextColor="#8e8e93"
                        value={username}
                        onChangeText={handleUsernameChange}
                      />
                    </View>
                    {usernameError ? (
                      <Text style={styles.errorText}>{usernameError}</Text>
                    ) : null}
                    {!usernameError && username && usernameAvailable && !isCheckingUsername && (
                      <Text style={styles.usernameAvailableText}>Username available ✓</Text>
                    )}
                    {isCheckingUsername && username && !usernameError && (
                      <View style={styles.usernameCheckingWrapper}>
                        <Animated.Text style={[styles.usernameCheckingIcon, spinStyle]}>⚽</Animated.Text>
                        <Text style={styles.usernameCheckingText}>Checking...</Text>
                      </View>
                    )}
                    {usernameSuggestions.length > 0 && (
                      <View style={styles.suggestionContainer}>
                        <Text style={styles.suggestionLabel}>Suggestions:</Text>
                        <View style={styles.suggestionChipsWrapper}>
                          {usernameSuggestions.map(s => (
                            <TouchableOpacity
                              key={s}
                              style={styles.suggestionChip}
                              onPress={() => {
                                setUsername(s)
                                setUsernameError("")
                                setUsernameSuggestions([])
                              }}
                            >
                              <Text style={styles.suggestionChipText}>{s}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    )}
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>Email</Text>
                    <View style={styles.inputContainer}>
                      <TextInput
                        style={styles.input}
                        placeholder="Email address"
                        placeholderTextColor="#8e8e93"
                        keyboardType="email-address"
                        value={email}
                        onChangeText={setEmail}
                      />
                    </View>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>Password</Text>
                    <View style={styles.inputContainer}>
                      <TextInput
                        style={styles.input}
                        placeholder="Password"
                        placeholderTextColor="#8e8e93"
                        secureTextEntry
                        value={password}
                        onChangeText={setPassword}
                      />
                    </View>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>Confirm Password</Text>
                    <View style={styles.inputContainer}>
                      <TextInput
                        style={styles.input}
                        placeholder="Confirm password"
                        placeholderTextColor="#8e8e93"
                        secureTextEntry
                        value={confirmPassword}
                        onChangeText={setConfirmPassword}
                      />
                    </View>
                  </View>

                  {/* GST field removed from initial registration. Will be captured in Owner profile setup screen. */}

                  <TouchableOpacity
                    style={[styles.primaryButton, (isLoading || usernameError !== "") && styles.buttonDisabled]}
                    onPress={handleSendOtp}
                    disabled={isLoading || usernameError !== ""}
                  >
                    <LinearGradient
                      colors={['#2ecc71', '#27ae60']}
                      style={styles.buttonGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                    >
                      <Text style={styles.primaryButtonText}>
                        {isLoading ? "Sending OTP..." : "Send OTP"}
                      </Text>
                    </LinearGradient>
                  </TouchableOpacity>

                  {/* Owner Email Login Option */}
                  {role === 'owner' && (
                    <View style={styles.ownerLoginSection}>
                      <Text style={styles.orText}>OR</Text>
                      <TouchableOpacity
                        style={styles.ownerEmailButton}
                        onPress={() => {
                          navigation.navigate('OwnerEmailLogin');
                        }}
                      >
                        <LinearGradient
                          colors={['#007AFF', '#0056D3']}
                          style={styles.buttonGradient}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 0 }}
                        >
                          <Text style={styles.primaryButtonText}>Owner Login</Text>
                        </LinearGradient>
                      </TouchableOpacity>
                    </View>
                  )}
                </>
              ) : (
                <>
                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>Username or Phone</Text>
                    <View style={styles.inputContainer}>
                      <TextInput
                        style={styles.input}
                        placeholder="Username or phone"
                        placeholderTextColor="#8e8e93"
                        value={loginInput}
                        onChangeText={setLoginInput}
                      />
                    </View>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>Password</Text>
                    <View style={styles.inputContainer}>
                      <TextInput
                        style={styles.input}
                        placeholder="Password"
                        placeholderTextColor="#8e8e93"
                        secureTextEntry
                        value={password}
                        onChangeText={setPassword}
                      />
                    </View>
                  </View>

                  <TouchableOpacity
                    style={[styles.primaryButton, isLoading && styles.buttonDisabled]}
                    onPress={handleLogin}
                    disabled={isLoading}
                  >
                    <LinearGradient
                      colors={['#3498db', '#2980b9']}
                      style={styles.buttonGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                    >
                      <Text style={styles.primaryButtonText}>
                        {isLoading ? "Signing In..." : "Sign In"}
                      </Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </>
              )}

              {/* Toggle Button - Only show for users, not owners */}
              {role === 'user' && (
                <TouchableOpacity style={styles.toggleButton} onPress={() => setIsRegistering(!isRegistering)}>
                  <Text style={styles.toggleButtonText}>
                    {isRegistering ? "Already have an account? Sign In" : "New to TurfBook? Join Now"}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </LinearGradient>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  backgroundGradient: {
    flex: 1,
  },
  patternOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.1,
  },
  sportEmoji: {
    fontSize: 60,
    color: '#ffffff',
  },
  sportEmojiContainer: {
    position: 'absolute',
  },
  keyboardView: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContainer: {
    flexGrow: 1,
    paddingTop: 60,
    justifyContent: 'center',
    minHeight: height - 120,
  },
  mobileContainer: {
    padding: 20,
  },
  tabletContainer: {
    padding: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  desktopContainer: {
    padding: 60,
    alignItems: "center",
    justifyContent: "center",
    maxWidth: 1400,
    alignSelf: "center",
    width: "100%",
  },
  header: {
    alignItems: "center",
    marginBottom: 40,
    paddingHorizontal: 20,
  },
  backButton: {
    alignSelf: "flex-start",
    marginBottom: 20,
    padding: 12,
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
  },
  backButtonText: {
    fontSize: 16,
    color: "#ffffff",
    fontWeight: "600",
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 30,
  },
  logoCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  logoText: {
    fontSize: 40,
    color: '#ffffff',
  },
  appName: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#ffffff',
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 3,
  },
  title: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#ffffff",
    marginBottom: 8,
    textAlign: "center",
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 3,
  },
  desktopTitle: {
    fontSize: 42,
  },
  subtitle: {
    fontSize: 16,
    color: "rgba(255,255,255,0.9)",
    textAlign: "center",
    lineHeight: 24,
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 3,
  },
  desktopSubtitle: {
    fontSize: 18,
  },
  formContainer: {
    backgroundColor: "rgba(255,255,255,0.95)",
    borderRadius: 25,
    padding: 30,
    marginHorizontal: 10,
    marginVertical: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 15,
    width: "100%",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
    alignSelf: "center",
  },
  /* Username suggestions */
  suggestionContainer: {
    marginTop: 6,
  },
  suggestionLabel: {
    fontSize: 12,
    color: '#555',
    marginBottom: 4,
    fontWeight: '600',
  },
  suggestionChipsWrapper: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  suggestionChip: {
    backgroundColor: 'rgba(52,152,219,0.12)',
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 14,
    marginRight: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(52,152,219,0.35)',
  },
  suggestionChipText: {
    color: '#2c3e50',
    fontSize: 13,
    fontWeight: '600',
  },
  usernameAvailableText: {
    color: '#27ae60',
    fontSize: 14,
    marginTop: 8,
    fontWeight: '600',
  },
  usernameCheckingText: {
    color: '#888',
    fontSize: 13,
    marginTop: 8,
    fontStyle: 'italic',
  },
  usernameCheckingWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  usernameCheckingIcon: {
    fontSize: 16,
    marginRight: 6,
  },
  desktopFormContainer: {
    maxWidth: 600,
    marginHorizontal: "auto",
  },
  inputGroup: {
    marginBottom: 24,
  },
  label: {
    fontSize: 16,
    fontWeight: "700",
    color: "#2c3e50",
    marginBottom: 12,
    textShadowColor: 'rgba(0,0,0,0.1)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  inputContainer: {
    backgroundColor: "#f8f9fa",
    borderRadius: 15,
    borderWidth: 2,
    borderColor: "#e9ecef",
    paddingHorizontal: 20,
    paddingVertical: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  input: {
    fontSize: 16,
    color: "#2c3e50",
    paddingVertical: 16,
    fontWeight: "500",
  },
  inputError: {
    borderColor: "#e74c3c",
    backgroundColor: "#fdf2f2",
  },
  errorText: {
    color: "#e74c3c",
    fontSize: 14,
    marginTop: 8,
    fontWeight: "600",
  },
  primaryButton: {
    borderRadius: 15,
    marginTop: 30,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },
  buttonGradient: {
    paddingVertical: 18,
    borderRadius: 15,
    alignItems: "center",
  },
  buttonDisabled: {
    opacity: 0.6,
    shadowOpacity: 0,
    elevation: 0,
  },
  primaryButtonText: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "bold",
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  toggleButton: {
    marginTop: 30,
    alignItems: "center",
    padding: 15,
    backgroundColor: "rgba(52, 152, 219, 0.1)",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(52, 152, 219, 0.3)",
  },
  toggleButtonText: {
    color: "#3498db",
    fontSize: 16,
    fontWeight: "700",
  },
  ownerLoginSection: {
    marginTop: 30,
    alignItems: 'center',
  },
  orText: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 15,
    color: '#666',
    textAlign: 'center',
  },
  ownerEmailButton: {
    borderRadius: 15,
    marginTop: 15,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },
})

export default SafeLoginScreen
