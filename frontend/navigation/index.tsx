import { useEffect, useState } from "react"
import { NavigationContainer } from "@react-navigation/native"
import { createNativeStackNavigator } from "@react-navigation/native-stack"
import type { RootStackParamList } from "../types/navigation"
import { getAuthStatus } from "../utils/auth"

// Import all screens
import SafeWelcomeScreen from "../screens/WelcomeScreen"
import FixedRoleSelectScreen from "../screens/RoleSelectScreen"
import SafeLoginScreen from "../screens/LoginScreen"
import SafeProfileScreen from "../screens/ProfileScreen"
import UserProfileScreen from "../screens/UserProfileScreen"
import InstagramLikePostUpload from "../screens/NewPostUploadScreen"
import OtpScreen from "../screens/OtpScreen"
import OwnerDetailsScreen from "../screens/OwnerDetailsScreen"
import TurfProfileViewScreen from "../screens/TurfProfileViewScreen"
import ChatScreen from "../screens/ChatScreen"

const Stack = createNativeStackNavigator<RootStackParamList>()

const AppNavigator = () => {
  const [isLoading, setIsLoading] = useState(true)
  const [initialRoute, setInitialRoute] = useState<keyof RootStackParamList>("AnimatedWelcome")

  useEffect(() => {
    checkInitialRoute()
  }, [])

  const checkInitialRoute = async () => {
    try {
      const authStatus = await getAuthStatus()

      console.log("Navigation - Auth status:", authStatus)

      if (authStatus.isLoggedIn) {
        // User is logged in, go to main welcome screen
        setInitialRoute("Welcome")
      } else if (authStatus.hasSeenWelcome) {
        // User has seen welcome animation, go to role select
        setInitialRoute("RoleSelect")
      } else {
        // First time user, show welcome animation
        setInitialRoute("AnimatedWelcome")
      }
    } catch (error) {
      console.error("Error checking initial route:", error)
      setInitialRoute("AnimatedWelcome")
    } finally {
      setIsLoading(false)
    }
  }

  if (isLoading) {
    return null // You can add a loading screen here
  }

  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName={initialRoute}
        screenOptions={{
          headerShown: false,
          animation: "slide_from_right",
        }}
      >
        {/* Welcome Animation Screen */}
        <Stack.Screen name="AnimatedWelcome" component={SafeWelcomeScreen} options={{ gestureEnabled: false }} />

        {/* Role Selection Screen */}
        <Stack.Screen name="RoleSelect" component={FixedRoleSelectScreen} options={{ gestureEnabled: false }} />

        {/* Login Screen */}
        <Stack.Screen name="Login" component={SafeLoginScreen} />

        {/* OTP Screen */}
        <Stack.Screen name="Otp" component={OtpScreen} />

        {/* Owner Details Screen */}
        <Stack.Screen name="OwnerDetails" component={OwnerDetailsScreen} />

        {/* Turf Profile View Screen */}
        <Stack.Screen name="TurfProfileView" component={TurfProfileViewScreen} />

        {/* Main Welcome Screen (after login) */}
        <Stack.Screen name="Welcome" component={SafeWelcomeScreen} options={{ gestureEnabled: false }} />

        {/* Profile Screen */}
        <Stack.Screen name="Profile" component={SafeProfileScreen} />

        {/* User Profile Screen (for viewing other users) */}
        <Stack.Screen name="UserProfile" component={UserProfileScreen} />

        {/* Post Upload Screen */}
        <Stack.Screen name="PostUpload" component={InstagramLikePostUpload} />

        {/* Chat Screen */}
        <Stack.Screen name="Chat" component={ChatScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  )
}

export default AppNavigator
