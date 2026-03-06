import { useEffect, useState } from "react"
import { View, ActivityIndicator, StyleSheet } from "react-native"
import { NavigationContainer } from "@react-navigation/native"
import { createNativeStackNavigator } from "@react-navigation/native-stack"
import type { RootStackParamList } from "../types/navigation"
import { logout } from "../utils/auth"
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
import BookSlotsScreen from "../screens/BookSlotsScreen"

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
      console.log('=== AUTH CHECK START ===');
      const AsyncStorage = require('@react-native-async-storage/async-storage').default;
      const token = await AsyncStorage.getItem('authToken');

      // No token — not logged in, always go to login/role select
      if (!token) {
        setInitialRoute('RoleSelect');
        return;
      }

      // Token exists — validate with backend (also fetches location in one call)
      let dbLocation = '';
      try {
        const api = require('../services/api').default;
        const res = await api.get('/user/location');
        dbLocation = res.data?.location || '';
        // Token is valid — sync location to AsyncStorage
        if (dbLocation) {
          await AsyncStorage.setItem('userLocation', dbLocation);
        } else {
          await AsyncStorage.removeItem('userLocation');
          setShowLocationModal(true);
        }
      } catch (err: any) {
        const status = err?.response?.status;
        if (status === 401 || status === 403) {
          // Token expired or invalid — clear everything and force login
          console.log('Navigation - Token invalid/expired, redirecting to login');
          await logout();
          setInitialRoute('RoleSelect');
          return;
        }
        // Network error — trust cached values, don't block the user
        console.log('Navigation - Network error during token check, using cache');
        const savedLocation = await AsyncStorage.getItem('userLocation');
        if (!savedLocation) setShowLocationModal(true);
      }

      // Token is valid — determine screen
      const userRole = await AsyncStorage.getItem('userRole');
      const savedScreen = await AsyncStorage.getItem('currentScreen');
      console.log('Navigation - Role:', userRole, 'Saved screen:', savedScreen);

      const validUserScreens = ['Welcome', 'Profile', 'PostUpload', 'PostFeed', 'FollowersFollowing', 'Notifications', 'Search', 'ChatList', 'Chat'];
      const validOwnerScreens = ['OwnerWelcome', 'TurfProfileView', 'PostUpload', 'PostFeed', 'FollowersFollowing', 'OwnerDetails', 'OwnerSearch'];
      const allValidScreens = [...validUserScreens, ...validOwnerScreens];

      if (savedScreen && allValidScreens.includes(savedScreen)) {
        const restore = savedScreen === 'Chat' ? 'ChatList' : savedScreen;
        console.log('Navigation - ✅ Restoring to:', restore);
        setInitialRoute(restore as keyof RootStackParamList);
        return;
      }

      setInitialRoute(userRole === 'owner' ? 'OwnerWelcome' : 'Welcome');
    } catch (error) {
      console.error("Error in auth check:", error);
      setInitialRoute('AnimatedWelcome');
    } finally {
      setIsLoading(false);
    }
  }

  if (isLoading) {
    return (
      <View style={splashStyles.container}>
        <ActivityIndicator size="large" color="#1976d2" />
      </View>
    )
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

              // Check location whenever user lands on a home screen (covers fresh registrations)
              if (['Welcome', 'OwnerWelcome'].includes(currentRoute.name)) {
                const savedLocation = await AsyncStorage.getItem('userLocation');
                if (!savedLocation) {
                  setShowLocationModal(true);
                }
              }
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
  <Stack.Screen name="BookSlots" component={BookSlotsScreen} options={{ headerShown: false }} />
  
        {/* Custom Rules Builder */}
        <Stack.Screen name="CustomRules" component={CustomRulesBuilder} />
      </Stack.Navigator>
    </NavigationContainer>
  </ToastProvider>
  )
}

export default AppNavigator

const splashStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a1929',
    alignItems: 'center',
    justifyContent: 'center',
  },
})
