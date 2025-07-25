// import React, { useEffect, useState } from 'react';
// import { ActivityIndicator, View } from 'react-native';
// import AsyncStorage from '@react-native-async-storage/async-storage';
// import { NavigationContainer } from '@react-navigation/native';
// import { createNativeStackNavigator } from '@react-navigation/native-stack';
// import { RootStackParamList } from './types/navigation';
// import TurfProfileViewScreen from './screens/TurfProfileViewScreen'; 
// import RoleSelectScreen from './screens/RoleSelectScreen';
// import LoginScreen from './screens/LoginScreen';
// import OtpScreen from './screens/OtpScreen';
// import WelcomeScreen from './screens/WelcomeScreen';
// import OwnerDetailsScreen from './screens/OwnerDetailsScreen'; // ✅ Add this

// const Stack = createNativeStackNavigator<RootStackParamList>();

// const AuthGate = () => {
//   const [initialRoute, setInitialRoute] = useState<string | null>(null);

//   useEffect(() => {
//     const checkLogin = async () => {
//       const token = await AsyncStorage.getItem('authToken');
//       const phone = await AsyncStorage.getItem('userPhone');
//       const role = await AsyncStorage.getItem('userRole');

//       if (token && phone && role) {
//         setInitialRoute('TurfProfileView');
//       } else {
//         setInitialRoute('RoleSelect');
//       }
//     };

//     checkLogin();
//   }, []);

//   if (!initialRoute) {
//     return (
//       <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
//         <ActivityIndicator size="large" />
//       </View>
//     );
//   }

//   return (
//     <NavigationContainer>
//       <Stack.Navigator initialRouteName={initialRoute as keyof RootStackParamList}>
//         <Stack.Screen name="RoleSelect" component={RoleSelectScreen} />
//         <Stack.Screen name="Login" component={LoginScreen} />
//         <Stack.Screen name="Otp" component={OtpScreen} />
//         <Stack.Screen name="Welcome" component={WelcomeScreen} />
//         <Stack.Screen name="OwnerDetails" component={OwnerDetailsScreen} /> 
//         <Stack.Screen name="TurfProfileView" component={TurfProfileViewScreen} />
//       </Stack.Navigator>
//     </NavigationContainer>
//   );
// };

// export default AuthGate;
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { RootStackParamList } from './types/navigation';
import RoleSelectScreen from './screens/RoleSelectScreen';
import LoginScreen from './screens/LoginScreen';
import OtpScreen from './screens/OtpScreen';
import WelcomeScreen from './screens/WelcomeScreen';
import OwnerDetailsScreen from './screens/OwnerDetailsScreen'; // Import OwnerDetailsScreen
import TurfProfileViewScreen from './screens/TurfProfileViewScreen'; // Import TurfProfileViewScreen
import PostUploadScreen from './screens/PostUploadScreen'; // Import PostUploadScreen

const Stack = createNativeStackNavigator<RootStackParamList>();

const AuthGate = () => {
  const [initialRoute, setInitialRoute] = useState<string | null>(null);

  useEffect(() => {
    const checkLogin = async () => {
      const token = await AsyncStorage.getItem('authToken');
      const phone = await AsyncStorage.getItem('userPhone');
      const role = await AsyncStorage.getItem('userRole');

      if (token && phone && role) {
        // Route based on user role
        if (role === 'owner') {
          setInitialRoute('TurfProfileView'); // Owners go to profile view
        } else {
          setInitialRoute('Welcome'); // Regular users go to welcome screen
        }
      } else {
        setInitialRoute('RoleSelect'); // Otherwise, start with role selection
      }
    };

    checkLogin();
  }, []);

  if (!initialRoute) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName={initialRoute as keyof RootStackParamList}>
        <Stack.Screen name="RoleSelect" component={RoleSelectScreen} />
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Otp" component={OtpScreen} />
        <Stack.Screen name="Welcome" component={WelcomeScreen} />
        <Stack.Screen name="OwnerDetails" component={OwnerDetailsScreen} />
        <Stack.Screen name="TurfProfileView" component={TurfProfileViewScreen} />
        <Stack.Screen name="PostUpload" component={PostUploadScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
};

export default AuthGate;
