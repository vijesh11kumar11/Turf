import { useEffect, useState } from "react"
import { NavigationContainer } from "@react-navigation/native"
import { createNativeStackNavigator } from "@react-navigation/native-stack"
import type { RootStackParamList } from "../types/navigation"
import { getAuthStatus } from "../utils/auth"
import CustomRulesBuilder from "../components/CustomRulesBuilder"
import ToastProvider from "../components/common/ToastProvider"
import LocationModal from "../components/LocationModal"

// Import all screens
import SafeWelcomeScreen from "../screens/WelcomeScreen"
import OwnerWelcomeScreen from "../screens/OwnerWelcomeScreen"
import FixedRoleSelectScreen from "../screens/RoleSelectScreen"
import SafeLoginScreen from "../screens/LoginScreen"
import OwnerEmailLoginScreen from "../screens/OwnerEmailLoginScreen"
import SafeProfileScreen from "../screens/ProfileScreen"
import UserProfileScreen from "../screens/UserProfileScreen"
import InstagramLikePostUpload from "../screens/NewPostUploadScreen"
import PostUploadScreen from "../screens/PostUploadScreen"
import PostFeedScreen from "../screens/PostFeedScreen"
import OtpScreen from "../screens/OtpScreen"
import OwnerDetailsScreen from "../screens/OwnerDetailsScreen"
import TurfProfileViewScreen from "../screens/TurfProfileViewScreen"
import ChatScreen from "../screens/ChatScreen"
import ChatList from "../screens/ChatList"
import ChatConversationScreen from "../screens/ChatConversationScreen"
import FollowersFollowingScreen from "../screens/FollowersFollowingScreen"
import NotificationScreen from "../screens/NotificationScreen"
import PostViewScreen from "../screens/PostViewScreen"
import SearchScreen from "../screens/SearchScreen"
import OwnerSearchScreen from "../screens/OwnerSearchScreen"
import CreateSlotsScreen from "../screens/CreateSlotsScreen"
import SlotDashboardScreen from "../screens/SlotDashboardScreen"
import OwnerSlotsScreen from "../screens/OwnerSlotsScreen"
import ManageSportsScreen from "../screens/ManageSportsScreen"
import BookingPolicyScreen from "../screens/BookingPolicyScreen"

const Stack = createNativeStackNavigator<RootStackParamList>()

const AppNavigator = () => {
  const [isLoading, setIsLoading] = useState(true)
  const [initialRoute, setInitialRoute] = useState<keyof RootStackParamList>("AnimatedWelcome")
  const [showLocationModal, setShowLocationModal] = useState(false)

  useEffect(() => {
    checkInitialRoute()
  }, [])

  const checkInitialRoute = async () => {
    try {
      console.log('=== RESTORATION PHASE START ===');
      const authStatus = await getAuthStatus()

      console.log("Navigation - Auth status:", authStatus)

      if (authStatus.isLoggedIn) {
        // Check user role to determine which welcome screen to show
        const AsyncStorage = require('@react-native-async-storage/async-storage').default
        const userRole = await AsyncStorage.getItem('userRole')

        // Check if location has been set — mandatory for all users/owners
        const savedLocation = await AsyncStorage.getItem('userLocation')
        if (!savedLocation) {
          setShowLocationModal(true)
        }
        
        // Check if we should restore to a saved screen
        const savedScreen = await AsyncStorage.getItem('currentScreen')
        console.log('Navigation - Saved screen:', savedScreen)
        console.log('Navigation - User role:', userRole)
        
  // Define valid screens for restoration based on role
  const validUserScreens = ['Welcome', 'Profile', 'PostUpload', 'PostFeed', 'FollowersFollowing', 'Notifications', 'Search', 'ChatList', 'Chat']
  const validOwnerScreens = ['OwnerWelcome', 'TurfProfileView', 'PostUpload', 'PostFeed', 'FollowersFollowing', 'OwnerDetails', 'OwnerSearch']
        const allValidScreens = [...validUserScreens, ...validOwnerScreens]
        
        console.log('Navigation - All valid screens:', allValidScreens)
        console.log('Navigation - Is saved screen valid?', savedScreen && allValidScreens.includes(savedScreen))
        
        if (savedScreen && allValidScreens.includes(savedScreen)) {
          // If last screen was Chat (which requires params), restore to ChatList instead
          const restore = savedScreen === 'Chat' ? 'ChatList' : savedScreen;
          console.log('Navigation - ✅ RESTORING to screen:', restore)
          setInitialRoute(restore as keyof RootStackParamList)
          console.log('Navigation - ✅ Initial route set to:', restore)
          return
        }
        
        console.log('Navigation - ❌ NOT RESTORING - Using default route')
        // Default route based on user role if no saved screen
        if (userRole === 'owner') {
          setInitialRoute("OwnerWelcome")
        } else {
          setInitialRoute("Welcome")
        }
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
    <ToastProvider>
      <LocationModal
        visible={showLocationModal}
        onLocationSaved={() => setShowLocationModal(false)}
      />
      <NavigationContainer
        onStateChange={async (state) => {
          // Save current screen to AsyncStorage for state persistence
          console.log('Navigation - State changed:', JSON.stringify(state, null, 2));
          if (state && state.routes && state.routes.length > 0) {
            // Get the current active route
            const currentRouteIndex = state.index || 0;
            const currentRoute = state.routes[currentRouteIndex];
            console.log('Navigation - Current route index:', currentRouteIndex);
            console.log('Navigation - Current route:', currentRoute);
            
            if (currentRoute && currentRoute.name) {
              const AsyncStorage = require('@react-native-async-storage/async-storage').default;
              await AsyncStorage.setItem('currentScreen', currentRoute.name);
              console.log('Navigation - Saved current screen:', currentRoute.name);
            }
          }
        }}
      >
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

        {/* Owner Email Login Screen */}
        <Stack.Screen name="OwnerEmailLogin" component={OwnerEmailLoginScreen} />

        {/* OTP Screen */}
        <Stack.Screen name="Otp" component={OtpScreen} />

        {/* Owner Details Screen */}
        <Stack.Screen name="OwnerDetails" component={OwnerDetailsScreen} />

        {/* Turf Profile View Screen */}
        <Stack.Screen name="TurfProfileView" component={TurfProfileViewScreen} />

        {/* Main Welcome Screen (after login) */}
        <Stack.Screen name="Welcome" component={SafeWelcomeScreen} options={{ gestureEnabled: false }} />

        {/* Owner Welcome Screen */}
        <Stack.Screen name="OwnerWelcome" component={OwnerWelcomeScreen} options={{ gestureEnabled: false }} />

        {/* Profile Screen */}
        <Stack.Screen name="Profile" component={SafeProfileScreen} />

        {/* User Profile Screen (for viewing other users) */}
        <Stack.Screen name="UserProfile" component={UserProfileScreen} />

        {/* Post Upload Screens */}
        <Stack.Screen name="PostUpload" component={PostUploadScreen} />

        {/* Post Feed Screen */}
        <Stack.Screen name="PostFeed" component={PostFeedScreen} />

        {/* Chat Screens */}
        <Stack.Screen name="Chat" component={ChatScreen} />
        <Stack.Screen name="ChatList" component={ChatList} />
        <Stack.Screen name="ChatConversation" component={ChatConversationScreen} />

        {/* Followers/Following Screen */}
        <Stack.Screen name="FollowersFollowing" component={FollowersFollowingScreen} />

        {/* Notifications Screen */}
        <Stack.Screen name="Notifications" component={NotificationScreen} />

        {/* Search Screen */}
        <Stack.Screen name="Search" component={SearchScreen} />

  {/* Owner Search Screen */}
  <Stack.Screen name="OwnerSearch" component={OwnerSearchScreen} />

        {/* Post View Screen */}
        <Stack.Screen name="PostView" component={PostViewScreen} />
  {/* Owner Slot Creation */}
  <Stack.Screen name="CreateSlots" component={CreateSlotsScreen} />
  <Stack.Screen name="SlotDashboard" component={SlotDashboardScreen} />
  <Stack.Screen name="OwnerSlots" component={OwnerSlotsScreen} />
  
  {/* Sports & Policy Management */}
  <Stack.Screen name="ManageSports" component={ManageSportsScreen} options={{ headerShown: true, title: 'Manage Sports' }} />
  <Stack.Screen name="BookingPolicy" component={BookingPolicyScreen} options={{ headerShown: true, title: 'Booking Policies' }} />
  
        {/* Custom Rules Builder */}
        <Stack.Screen name="CustomRules" component={CustomRulesBuilder} />
      </Stack.Navigator>
    </NavigationContainer>
  </ToastProvider>
  )
}

export default AppNavigator
