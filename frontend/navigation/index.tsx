// import React from 'react';
// import { NavigationContainer } from '@react-navigation/native';
// import { createNativeStackNavigator } from '@react-navigation/native-stack';
// import RoleSelectScreen from '../screens/RoleSelectScreen';
// import LoginScreen from '../screens/LoginScreen';
// import OtpScreen from '../screens/OtpScreen';
// import WelcomeScreen from '../screens/WelcomeScreen';
// import { RootStackParamList } from '../types/navigation';
// import OwnerDetailsScreen from '../screens/OwnerDetailsScreen'; // ✅ Import it
// import TurfProfileViewScreen from '../screens/TurfProfileViewScreen'; // ✅ Import it
// const Stack = createNativeStackNavigator<RootStackParamList>();

// const AppNavigator = () => {
//   return (
//     <NavigationContainer>

// <Stack.Navigator initialRouteName="RoleSelect" screenOptions={{ headerShown: false }}>
//   <Stack.Screen name="RoleSelect" component={RoleSelectScreen} />
//   <Stack.Screen name="Login" component={LoginScreen} />
//   <Stack.Screen name="Otp" component={OtpScreen} />
//   <Stack.Screen name="Welcome" component={WelcomeScreen} />
// <Stack.Screen name="TurfProfileView" component={TurfProfileViewScreen} />
//   <Stack.Screen name="OwnerDetails" component={OwnerDetailsScreen} /> {/* ✅ Don't comment like this inside the tag */}
// </Stack.Navigator>

//     </NavigationContainer>
//   );
// };

// export default AppNavigator;
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import RoleSelectScreen from '../screens/RoleSelectScreen';
import LoginScreen from '../screens/LoginScreen';
import OtpScreen from '../screens/OtpScreen';
import WelcomeScreen from '../screens/WelcomeScreen';
import OwnerDetailsScreen from '../screens/OwnerDetailsScreen'; // Import OwnerDetailsScreen
import TurfProfileViewScreen from '../screens/TurfProfileViewScreen'; // Import TurfProfileViewScreen
import ProfileScreen from '../screens/ProfileScreen';
import PostUploadScreen from '../screens/PostUploadScreen'; // Add missing PostUploadScreen import

const Stack = createNativeStackNavigator();

const AppNavigator = () => {
  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName="RoleSelect" screenOptions={{ headerShown: false }}>
        <Stack.Screen name="RoleSelect" component={RoleSelectScreen} />
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Otp" component={OtpScreen} />
        <Stack.Screen name="Welcome" component={WelcomeScreen} />
        <Stack.Screen name="TurfProfileView" component={TurfProfileViewScreen} />
        <Stack.Screen name="OwnerDetails" component={OwnerDetailsScreen} />
        <Stack.Screen name="Profile" component={ProfileScreen} />
        <Stack.Screen name="PostUpload" component={PostUploadScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
};

export default AppNavigator;
