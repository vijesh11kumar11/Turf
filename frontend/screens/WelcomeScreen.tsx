// import React from 'react';
// import { View, Text, StyleSheet, Button } from 'react-native';
// import { useNavigation } from '@react-navigation/native';
// import { logout } from '../utils/auth';
// import { NativeStackNavigationProp } from '@react-navigation/native-stack';
// import { RootStackParamList } from '../types/navigation'; // 👈 make sure this path is correct

// type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'Welcome'>;

// const WelcomeScreen = () => {
//   const navigation = useNavigation<NavigationProp>();

//   const handleLogout = async () => {
//     await logout();
//     navigation.reset({
//       index: 0,
//       routes: [{ name: 'RoleSelect' }],
//     });
//   };

//   return (
//     <View style={styles.container}>
//       <Text style={styles.title}>🎉 Welcome!</Text>
//       <Text style={styles.subtitle}>You're now logged in.</Text>
//       <Button title="Logout" onPress={handleLogout} />
//     </View>
//   );
// };

// export default WelcomeScreen;

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     justifyContent: 'center',
//     alignItems: 'center',
//   },
//   title: {
//     fontSize: 24,
//     fontWeight: 'bold',
//   },
//   subtitle: {
//     marginTop: 8,
//     fontSize: 16,
//   },
// });


import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Button, TouchableOpacity, Image } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types/navigation';
import { logout } from '../utils/auth'; // Ensure this import is correct
import axios from 'axios';
import { API_BASE_URL } from '../config/env';


type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'Welcome'>;

const WelcomeScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const [profileData, setProfileData] = useState<any>(null);

  const fetchProfileData = async () => {
    const username = await AsyncStorage.getItem('username');
    const profilePhoto = await AsyncStorage.getItem('profilePhoto');
    const bio = await AsyncStorage.getItem('bio');
    
    console.log('WelcomeScreen - Loading stored data:');
    console.log('Username:', username);
    console.log('Profile Photo:', profilePhoto);
    console.log('Bio:', bio);
    
    // If profile data is missing (bio and profilePhoto are both null), fetch from server
    if ((!bio || bio === 'null') && (!profilePhoto || profilePhoto === 'null')) {
      console.log('WelcomeScreen - Profile data missing, fetching from server...');
      try {
        const token = await AsyncStorage.getItem('authToken');
        if (token) {
          const response = await axios.get(`${API_BASE_URL}/user/profile`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          
          if (response.data.success) {
            const serverBio = response.data.user.bio || '';
            const serverProfilePhoto = response.data.user.profilePhoto || '';
            
            // Save fetched data to AsyncStorage
            await AsyncStorage.setItem('bio', serverBio);
            if (serverProfilePhoto) {
              const fullPhotoUrl = serverProfilePhoto.startsWith('http') 
                ? serverProfilePhoto 
                : `${API_BASE_URL}${serverProfilePhoto}`;
              await AsyncStorage.setItem('profilePhoto', fullPhotoUrl);
            }
            
            console.log('WelcomeScreen - Fetched profile data from server:', {
              bio: serverBio || 'empty',
              profilePhoto: serverProfilePhoto || 'empty'
            });
            
            // Update local state with fetched data
            setProfileData({ 
              username: username || '', 
              profilePhoto: serverProfilePhoto ? (serverProfilePhoto.startsWith('http') ? serverProfilePhoto : `${API_BASE_URL}${serverProfilePhoto}`) : '', 
              bio: serverBio || '' 
            });
            return;
          }
        }
      } catch (error: any) {
        console.log('WelcomeScreen - Could not fetch profile data from server:', error.response?.data?.error || error.message);
      }
    }
    
    setProfileData({ 
      username: username || '', 
      profilePhoto: profilePhoto || '', 
      bio: bio || '' 
    });
  };

  useEffect(() => {
    fetchProfileData();
  }, []);

  // Refresh profile data when screen comes into focus (after returning from Profile screen)
  useFocusEffect(
    React.useCallback(() => {
      fetchProfileData();
    }, [])
  );

  const handleProfileClick = () => {
    navigation.navigate('Profile');
  };

  const handleLogout = async () => {
    await logout();
    navigation.reset({
      index: 0,
      routes: [{ name: 'RoleSelect' }],
    });
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>🎉 Welcome!</Text>
      <Text style={styles.subtitle}>You're now logged in.</Text>

      <TouchableOpacity onPress={handleProfileClick} style={styles.profileContainer}>
        {profileData && profileData.profilePhoto ? (
          <Image source={{ uri: profileData.profilePhoto }} style={styles.profileImage} />
        ) : (
          <Text style={styles.profileInitial}>{profileData?.username?.[0] || 'U'}</Text>
        )}
      </TouchableOpacity>

      <Button title="Logout" onPress={handleLogout} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 24, fontWeight: 'bold' },
  subtitle: { marginTop: 8, fontSize: 16 },
  profileContainer: {
    marginTop: 20,
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#ccc',
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileImage: {
    width: 60,
    height: 60,
    borderRadius: 30,
  },
  profileInitial: {
    fontSize: 24,
    color: '#fff',
    fontWeight: 'bold',
  },
});

export default WelcomeScreen;
