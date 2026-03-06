import AsyncStorage from "@react-native-async-storage/async-storage"

export const checkLogin = async () => {
  const token = await AsyncStorage.getItem("authToken")
  const role = await AsyncStorage.getItem("userRole")
  
  if (token && role) {
    if (role === 'owner') {
      // For owners, check for email instead of phone
      const email = await AsyncStorage.getItem("userEmail")
      if (email) {
        return { token, email, role }
      }
    } else {
      // For users, check for phone
      const phone = await AsyncStorage.getItem("userPhone")
      if (phone) {
        return { token, phone, role }
      }
    }
  }
  return null
}

export const logout = async () => {
  try {
    // Clear ALL authentication and user-related data
    await AsyncStorage.multiRemove([
      "authToken", 
      "userPhone", 
      "userRole", 
      "username", 
      "currentScreen",
      "bio",
      "profilePhoto",
      "userLocation",
      "ownerId",
      "userEmail"
    ])

  if(__DEV__) console.log("Auth - User logged out successfully, all data cleared")
  } catch (error) {
    console.error("Error during logout:", error)
  }
}

export const clearWelcomeFlag = async () => {
  try {
    await AsyncStorage.removeItem("hasSeenWelcome")
  if(__DEV__) console.log("Auth - Welcome flag cleared")
  } catch (error) {
    console.error("Error clearing welcome flag:", error)
  }
}

export const setWelcomeSeen = async () => {
  try {
    await AsyncStorage.setItem("hasSeenWelcome", "true")
  if(__DEV__) console.log("Auth - Welcome flag set")
  } catch (error) {
    console.error("Error setting welcome flag:", error)
  }
}

export const clearAllAuthData = async () => {
  try {
    // Clear ALL authentication and user-related data including any cached tokens
    await AsyncStorage.multiRemove([
      "authToken", 
      "userPhone", 
      "userRole", 
      "username", 
      "currentScreen",
      "bio",
      "profilePhoto",
      "hasSeenWelcome"
    ])

  if(__DEV__) console.log("Auth - All authentication data cleared")
  } catch (error) {
    console.error("Error clearing all auth data:", error)
  }
}

export const hasSeenWelcome = async () => {
  try {
    const seen = await AsyncStorage.getItem("hasSeenWelcome")
    return seen === "true"
  } catch (error) {
    console.error("Error checking welcome flag:", error)
    return false
  }
}

export const getAuthStatus = async () => {
  try {
    const loginData = await checkLogin()
    const welcomeSeen = await hasSeenWelcome()

    return {
      isLoggedIn: !!loginData,
      hasSeenWelcome: welcomeSeen,
      userData: loginData,
    }
  } catch (error) {
    console.error("Error getting auth status:", error)
    return {
      isLoggedIn: false,
      hasSeenWelcome: false,
      userData: null,
    }
  }
}
