
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { RootStackParamList } from './types/navigation';
import RoleSelectScreen from './screens/RoleSelectScreen';
import LoginScreen from './screens/LoginScreen';
import OwnerEmailLoginScreen from './screens/OwnerEmailLoginScreen';
import OtpScreen from './screens/OtpScreen';
import WelcomeScreen from './screens/WelcomeScreen';
import OwnerWelcomeScreen from './screens/OwnerWelcomeScreen';
import OwnerDetailsScreen from './screens/OwnerDetailsScreen';
import TurfProfileViewScreen from './screens/TurfProfileViewScreen';
import PostUploadScreen from './screens/PostUploadScreen';
import PostFeedScreen from './screens/PostFeedScreen';
import ProfileScreen from './screens/ProfileScreen';
import ChatList from './screens/ChatList';
import ChatConversationScreen from './screens/ChatConversationScreen';
import FollowersFollowingScreen from './screens/FollowersFollowingScreen';
import NotificationScreen from './screens/NotificationScreen';
import PostViewScreen from './screens/PostViewScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

const AuthGate = () => {
  const [initialRoute, setInitialRoute] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [initialState, setInitialState] = useState();

  useEffect(() => {
    const restoreState = async () => {
      try {
        const token = await AsyncStorage.getItem('authToken');
        const phone = await AsyncStorage.getItem('userPhone');
        const role = await AsyncStorage.getItem('userRole');
        const username = await AsyncStorage.getItem('username');
        const currentScreen = await AsyncStorage.getItem('currentScreen');

        console.log('AuthGate - Checking login status...');
        console.log('AuthGate - Token:', token ? 'exists' : 'null');
        console.log('AuthGate - Phone:', phone);
        console.log('AuthGate - Role:', role);
        console.log('AuthGate - Username:', username);
        console.log('AuthGate - Current Screen:', currentScreen);

        // Check if user is fully authenticated (all required fields present)
        if (token && phone && role && username) {
          console.log('AuthGate - User is authenticated');
          // If user is authenticated, restore to the last screen they were on
          // Define valid screens for restoration based on role
          const validUserScreens = ['Welcome', 'Profile', 'PostUpload', 'PostFeed', 'FollowersFollowing', 'Notifications', 'ChatList', 'Chat']
          const validOwnerScreens = ['OwnerWelcome', 'TurfProfileView', 'PostUpload', 'PostFeed', 'FollowersFollowing', 'OwnerDetails']
          const allValidScreens = [...validUserScreens, ...validOwnerScreens]
          
          if (currentScreen && allValidScreens.includes(currentScreen)) {
            console.log('AuthGate - Restoring to screen:', currentScreen);
            setInitialRoute(currentScreen);
          } else {
            // Route based on user role if no saved screen or invalid screen
            if (role === 'owner') {
              console.log('AuthGate - Routing owner to OwnerWelcome');
              setInitialRoute('OwnerWelcome');
            } else {
              console.log('AuthGate - Routing user to Welcome');
              setInitialRoute('Welcome');
            }
          }
        } else {
          console.log('AuthGate - User not authenticated, clearing any leftover data');
          // Clear any partial/leftover data to ensure clean state
          await AsyncStorage.multiRemove(['authToken', 'userPhone', 'userRole', 'username', 'currentScreen']);
          setInitialRoute('RoleSelect');
        }
      } catch (error) {
        console.error('AuthGate - Error restoring state:', error);
        setInitialRoute('RoleSelect');
      } finally {
        setIsReady(true);
      }
    };

    restoreState();
  }, []);

  if (!isReady) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <NavigationContainer
      onStateChange={(state) => {
        // Save current screen whenever navigation changes
        const saveCurrentScreen = async () => {
          try {
            const token = await AsyncStorage.getItem('authToken');
            if (token && state) {
              const currentRouteName = state.routes[state.index]?.name;
              if (currentRouteName) {
                console.log('AuthGate - Saving current screen:', currentRouteName);
                await AsyncStorage.setItem('currentScreen', currentRouteName);
              }
            }
          } catch (error) {
            console.error('AuthGate - Error saving current screen:', error);
          }
        };
        saveCurrentScreen();
      }}
    >
      <Stack.Navigator 
        initialRouteName={initialRoute as keyof RootStackParamList} 
        screenOptions={{ headerShown: false }}
      >
        <Stack.Screen name="RoleSelect" component={RoleSelectScreen} />
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="OwnerEmailLogin" component={OwnerEmailLoginScreen} />
        <Stack.Screen name="Otp" component={OtpScreen} />
        <Stack.Screen name="Welcome" component={WelcomeScreen} />
        <Stack.Screen name="OwnerWelcome" component={OwnerWelcomeScreen} />
        <Stack.Screen name="Profile" component={ProfileScreen} />
        <Stack.Screen name="OwnerDetails" component={OwnerDetailsScreen} />
        <Stack.Screen name="TurfProfileView" component={TurfProfileViewScreen} />
        <Stack.Screen name="PostUpload" component={PostUploadScreen} />
        <Stack.Screen name="PostFeed" component={PostFeedScreen} />
        <Stack.Screen name="ChatList" component={ChatList} />
        <Stack.Screen name="ChatConversation" component={ChatConversationScreen} />
        <Stack.Screen name="FollowersFollowing" component={FollowersFollowingScreen} />
        <Stack.Screen name="Notifications" component={NotificationScreen} />
        <Stack.Screen name="PostView" component={PostViewScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
};

export default AuthGate;

