// import React, { useEffect, useState } from 'react';
// import {
//   View,
//   Text,
//   Image,
//   StyleSheet,
//   TouchableOpacity,
//   FlatList,
//   ActivityIndicator,
// } from 'react-native';
// import axios from 'axios';
// import { useRoute, RouteProp } from '@react-navigation/native';
// import { API_BASE_URL } from '../config/env';
// import { RootStackParamList } from '../types/navigation';

// type TurfProfileRouteProp = RouteProp<RootStackParamList, 'TurfProfileView'>;

// const TurfProfileViewScreen = () => {
//   const route = useRoute<TurfProfileRouteProp>();
//   console.log("🧾 Route Params:", route.params);
//   const { ownerId } = route.params;

//   const [profile, setProfile] = useState<any>(null);
//   const [loading, setLoading] = useState(true);

//   const fetchProfile = async () => {
//     try {
//       const res = await axios.get(`${API_BASE_URL}/turf/${ownerId}/profile`);
//       setProfile(res.data);
//     } catch (err) {
//       console.error('Error fetching profile:', err);
//     } finally {
//       setLoading(false);
//     }
//   };

//   useEffect(() => {
//     fetchProfile();
//   }, []);

//   if (loading) {
//     return (
//       <View style={styles.center}>
//         <ActivityIndicator size="large" color="#007AFF" />
//       </View>
//     );
//   }

//   if (!profile) {
//     return (
//       <View style={styles.center}>
//         <Text>Failed to load profile.</Text>
//       </View>
//     );
//   }

//   return (
//     <View style={styles.container}>
//       {/* TOP */}
//       <View style={styles.header}>
//         <Image source={{ uri: profile.logo }} style={styles.logo} />
//         <Text style={styles.turfName}>
//           {profile.turfName} {profile.isVerified && '✔️'}
//         </Text>

//         <View style={styles.statsRow}>
//           <Text style={styles.statText}>Posts: {profile.posts.length}</Text>
//           <Text style={styles.statText}>Followers: {profile.followers}</Text>
//           <Text style={styles.statText}>Following: {profile.following}</Text>
//         </View>

//         {profile.isOwnProfile ? (
//           <TouchableOpacity style={styles.button}>
//             <Text>Edit Profile</Text>
//           </TouchableOpacity>
//         ) : (
//           <TouchableOpacity style={styles.button}>
//             <Text>{profile.isFollowing ? 'Unfollow' : 'Follow'}</Text>
//           </TouchableOpacity>
//         )}
//       </View>

//       {/* BIO SECTION */}
//       <View style={styles.bioSection}>
//         <Text>📍 {profile.location}</Text>
//         <Text>🕒 {profile.timings}</Text>
//         <Text>🛠️ Facilities: {profile.facilities.join(', ')}</Text>
//       </View>

//       {/* POSTS GRID */}
//       <FlatList
//         data={profile.posts}
//         numColumns={3}
//         keyExtractor={(item, index) => index.toString()}
//         renderItem={({ item }) => (
//           <Image source={{ uri: item }} style={styles.gridImage} />
//         )}
//       />
//     </View>
//   );
// };

// export default TurfProfileViewScreen;

// const styles = StyleSheet.create({
//   container: { flex: 1, backgroundColor: '#fff' },
//   center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
//   header: { alignItems: 'center', padding: 20 },
//   logo: {
//     width: 100,
//     height: 100,
//     borderRadius: 50,
//     marginBottom: 10,
//     borderWidth: 1,
//     borderColor: '#ccc',
//   },
//   turfName: { fontSize: 22, fontWeight: 'bold' },
//   statsRow: {
//     flexDirection: 'row',
//     marginTop: 10,
//     justifyContent: 'center',
//     gap: 20,
//   },
//   statText: { fontSize: 14 },
//   button: {
//     backgroundColor: '#eee',
//     paddingHorizontal: 20,
//     paddingVertical: 8,
//     borderRadius: 6,
//     marginTop: 10,
//   },
//   bioSection: {
//     paddingHorizontal: 20,
//     marginBottom: 15,
//   },
//   gridImage: {
//     width: '33%',
//     aspectRatio: 1,
//     borderWidth: 1,
//     borderColor: '#eee',
//   },
// });















// import React, { useEffect, useState } from 'react';
// import {
//   View,
//   Text,
//   Image,
//   StyleSheet,
//   TouchableOpacity,
//   FlatList,
//   ActivityIndicator,
//   TextInput,
//   Alert,
// } from 'react-native';
// import axios from 'axios';
// import { useRoute, RouteProp } from '@react-navigation/native';
// import * as ImagePicker from 'expo-image-picker';
// import { API_BASE_URL } from '../config/env';
// import { RootStackParamList } from '../types/navigation';

// type TurfProfileRouteProp = RouteProp<RootStackParamList, 'TurfProfileView'>;

// const TurfProfileViewScreen = () => {
//   const route = useRoute<TurfProfileRouteProp>();
//   const { ownerId } = route.params || {};

//   const [profile, setProfile] = useState<any>(null);
//   const [loading, setLoading] = useState(true);
//   const [editMode, setEditMode] = useState(false);
//   const [newBio, setNewBio] = useState('');
//   const [updating, setUpdating] = useState(false);

//   const fetchProfile = async () => {
//     if (!ownerId) return;
//     try {
//       const res = await axios.get(`${API_BASE_URL}/turf/${ownerId}/profile`);
//       setProfile(res.data);
//       setNewBio(res.data.bio || '');
//     } catch (err) {
//       console.error('Error fetching profile:', err);
//     } finally {
//       setLoading(false);
//     }
//   };

//   const pickImage = async () => {
//     const result = await ImagePicker.launchImageLibraryAsync({
//       mediaTypes: ['images'],
//       allowsEditing: true,
//       quality: 0.8,
//     });

//     if (!result.canceled && result.assets.length > 0) {
//       const selected = result.assets[0];
//       const formData = new FormData();
//       formData.append('logo', {
//         uri: selected.uri,
//         name: 'logo.jpg',
//         type: 'image/jpeg',
//       } as any);

//       try {
//         setUpdating(true);
//         await axios.patch(`${API_BASE_URL}/turf/${ownerId}/update`, formData, {
//           headers: { 'Content-Type': 'multipart/form-data' },
//         });
//         fetchProfile();
//       } catch (error) {
//         Alert.alert('Upload failed', 'Error updating profile image.');
//       } finally {
//         setUpdating(false);
//       }
//     }
//   };

//   const updateBio = async () => {
//     try {
//       setUpdating(true);
//       await axios.patch(`${API_BASE_URL}/turf/${ownerId}/update`, { bio: newBio });
//       fetchProfile();
//       setEditMode(false);
//     } catch (err) {
//       Alert.alert('Update failed', 'Could not update bio.');
//     } finally {
//       setUpdating(false);
//     }
//   };

//   useEffect(() => {
//     fetchProfile();
//   }, []);

//   if (!ownerId) {
//     return (
//       <View style={styles.center}>
//         <Text>Owner ID not provided.</Text>
//       </View>
//     );
//   }

//   if (loading) {
//     return (
//       <View style={styles.center}>
//         <ActivityIndicator size="large" color="#007AFF" />
//       </View>
//     );
//   }

//   if (!profile) {
//     return (
//       <View style={styles.center}>
//         <Text>Failed to load profile.</Text>
//       </View>
//     );
//   }

//   return (
//     <View style={styles.container}>
//       <View style={styles.header}>
//         <TouchableOpacity onPress={pickImage}>
//           <Image
//             source={
//               profile.logo
//                 ? { uri: profile.logo }
//                 : require('../assets/default-logo.png') // Local fallback image
//             }
//             style={styles.logo}
//           />
//         </TouchableOpacity>
//         <Text style={styles.turfName}>
//           {profile.turfName} {profile.isVerified && '✔️'}
//         </Text>

//         <View style={styles.statsRow}>
//           <Text style={styles.statText}>Posts: {profile.posts?.length || 0}</Text>
//           <Text style={styles.statText}>Followers: {profile.followers}</Text>
//           <Text style={styles.statText}>Following: {profile.following}</Text>
//         </View>

//         {profile.isOwnProfile && (
//           <TouchableOpacity style={styles.button} onPress={() => setEditMode(!editMode)}>
//             <Text>{editMode ? 'Cancel' : 'Edit Profile'}</Text>
//           </TouchableOpacity>
//         )}
//       </View>

//       <View style={styles.bioSection}>
//         <Text>📍 {profile.location}</Text>
//         <Text>🕒 {profile.timings}</Text>
//         <Text>🛠️ Facilities: {profile.facilities.join(', ')}</Text>

//         {editMode ? (
//           <>
//             <TextInput
//               style={styles.input}
//               value={newBio}
//               onChangeText={setNewBio}
//               multiline
//               placeholder="Enter your bio"
//             />
//             <TouchableOpacity style={styles.button} onPress={updateBio} disabled={updating}>
//               <Text>Save Bio</Text>
//             </TouchableOpacity>
//           </>
//         ) : (
//           <Text style={{ marginTop: 8 }}>📝 {profile.bio || 'No bio available.'}</Text>
//         )}
//       </View>

//       <FlatList
//         data={profile.posts}
//         numColumns={3}
//         keyExtractor={(item, index) => index.toString()}
//         renderItem={({ item }) => (
//           <Image source={{ uri: item }} style={styles.gridImage} />
//         )}
//       />
//     </View>
//   );
// };

// export default TurfProfileViewScreen;

// const styles = StyleSheet.create({
//   container: { flex: 1, backgroundColor: '#fff' },
//   center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
//   header: { alignItems: 'center', padding: 20 },
//   logo: {
//     width: 100,
//     height: 100,
//     borderRadius: 50,
//     marginBottom: 10,
//     borderWidth: 1,
//     borderColor: '#ccc',
//   },
//   turfName: { fontSize: 22, fontWeight: 'bold' },
//   statsRow: {
//     flexDirection: 'row',
//     marginTop: 10,
//     justifyContent: 'center',
//     gap: 20,
//   },
//   statText: { fontSize: 14 },
//   button: {
//     backgroundColor: '#eee',
//     paddingHorizontal: 20,
//     paddingVertical: 8,
//     borderRadius: 6,
//     marginTop: 10,
//   },
//   bioSection: {
//     paddingHorizontal: 20,
//     marginBottom: 15,
//   },
//   input: {
//     borderColor: '#ccc',
//     borderWidth: 1,
//     padding: 8,
//     marginTop: 10,
//     borderRadius: 5,
//   },
//   gridImage: {
//     width: '33%',
//     aspectRatio: 1,
//     borderWidth: 1,
//     borderColor: '#eee',
//   },
// });







import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  TextInput,
  Alert,
} from 'react-native';
import axios from 'axios';
import { useRoute, RouteProp } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../config/env';
import { RootStackParamList } from '../types/navigation';

type TurfProfileRouteProp = RouteProp<RootStackParamList, 'TurfProfileView'>;

const TurfProfileViewScreen = () => {
  const route = useRoute<TurfProfileRouteProp>();

  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [editMode, setEditMode] = useState(false);
  const [newBio, setNewBio] = useState('');
  const [updating, setUpdating] = useState(false);

  // Load ownerId from param or async storage
  useEffect(() => {
    const loadOwnerId = async () => {
      if (route.params?.ownerId) {
        setOwnerId(route.params.ownerId);
        await AsyncStorage.setItem('ownerId', route.params.ownerId);
      } else {
        const stored = await AsyncStorage.getItem('ownerId');
        if (stored) setOwnerId(stored);
      }
    };
    loadOwnerId();
  }, [route.params]);

  const fetchProfile = async () => {
    if (!ownerId) return;
    try {
      const res = await axios.get(`${API_BASE_URL}/turf/${ownerId}/profile`);
      setProfile(res.data);
      setNewBio(res.data.bio || '');
    } catch (err) {
      console.error('Error fetching profile:', err);
    } finally {
      setLoading(false);
    }
  };

  // const pickImage = async () => {
  //   const result = await ImagePicker.launchImageLibraryAsync({
  //     mediaTypes: ['images'],
  //     allowsEditing: true,
  //     quality: 0.8,
  //   });

  //   if (!result.canceled && result.assets.length > 0) {
  //     const selected = result.assets[0];
  //     const formData = new FormData();
  //     formData.append('logo', {
  //       uri: selected.uri,
  //       name: 'logo.jpg',
  //       type: 'image/jpeg',
  //     } as any);

  //     try {
  //       setUpdating(true);
  //       await axios.patch(`${API_BASE_URL}/turf/${ownerId}/update`, formData, {
  //         headers: { 'Content-Type': 'multipart/form-data' },
  //       });
  //       fetchProfile();
  //     } catch (error) {
  //       Alert.alert('Upload failed', 'Error updating profile image.');
  //     } finally {
  //       setUpdating(false);
  //     }
  //   }
  // };
const pickImage = async () => {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images, // Corrected here
    allowsEditing: true,
    quality: 0.8,
  });

  if (!result.canceled && result.assets.length > 0) {
    const selected = result.assets[0];

    // Create a Blob from the image URI
    const uri = selected.uri;
    const response = await fetch(uri);
    const blob = await response.blob();

    // Create FormData with the Blob
    const formData = new FormData();
    formData.append('logo', blob, 'logo.jpg');

    try {
      setUpdating(true);
      await axios.patch(`${API_BASE_URL}/turf/${ownerId}/update`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      fetchProfile(); // Refresh the profile after updating
    } catch (error) {
      Alert.alert('Upload failed', 'Error updating profile image.');
    } finally {
      setUpdating(false);
    }
  }
};

  const updateBio = async () => {
    try {
      setUpdating(true);
      await axios.patch(`${API_BASE_URL}/turf/${ownerId}/update`, { bio: newBio });
      fetchProfile();
      setEditMode(false);
    } catch (err) {
      Alert.alert('Update failed', 'Could not update bio.');
    } finally {
      setUpdating(false);
    }
  };

  useEffect(() => {
    if (ownerId) fetchProfile();
  }, [ownerId]);

  if (!ownerId) {
    return (
      <View style={styles.center}>
        <Text>Owner ID not provided.</Text>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={styles.center}>
        <Text>Failed to load profile.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={pickImage}>
        
          <Image
  source={
    profile.logo
      ? { uri: profile.logo } // ✅ this should now be full URL
      : require('../assets/default-logo.png')
  }
  style={styles.logo}
/>
        </TouchableOpacity>
        <Text style={styles.turfName}>
          {profile.turfName} {profile.isVerified && '✔️'}
        </Text>

        <View style={styles.statsRow}>
          <Text style={styles.statText}>Posts: {profile.posts?.length || 0}</Text>
          <Text style={styles.statText}>Followers: {profile.followers}</Text>
          <Text style={styles.statText}>Following: {profile.following}</Text>
        </View>

        {profile.isOwnProfile && (
          <TouchableOpacity style={styles.button} onPress={() => setEditMode(!editMode)}>
            <Text>{editMode ? 'Cancel' : 'Edit Profile'}</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.bioSection}>
        <Text>📍 {profile.location}</Text>
        <Text>🕒 {profile.timings}</Text>
        <Text>🛠️ Facilities: {profile.facilities.join(', ')}</Text>

        {editMode ? (
          <>
            <TextInput
              style={styles.input}
              value={newBio}
              onChangeText={setNewBio}
              multiline
              placeholder="Enter your bio"
            />
            <TouchableOpacity style={styles.button} onPress={updateBio} disabled={updating}>
              <Text>Save Bio</Text>
            </TouchableOpacity>
          </>
        ) : (
          <Text style={{ marginTop: 8 }}>📝 {profile.bio || 'No bio available.'}</Text>
        )}
      </View>

      <FlatList
        data={profile.posts}
        numColumns={3}
        keyExtractor={(item, index) => index.toString()}
        renderItem={({ item }) => (
          <Image source={{ uri: item }} style={styles.gridImage} />
        )}
      />
    </View>
  );
};

export default TurfProfileViewScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { alignItems: 'center', padding: 20 },
  logo: {
    width: 100,
    height: 100,
    borderRadius: 50,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#ccc',
  },
  turfName: { fontSize: 22, fontWeight: 'bold' },
  statsRow: {
    flexDirection: 'row',
    marginTop: 10,
    justifyContent: 'center',
    gap: 20,
  },
  statText: { fontSize: 14 },
  button: {
    backgroundColor: '#eee',
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 6,
    marginTop: 10,
  },
  bioSection: {
    paddingHorizontal: 20,
    marginBottom: 15,
  },
  input: {
    borderColor: '#ccc',
    borderWidth: 1,
    padding: 8,
    marginTop: 10,
    borderRadius: 5,
  },
  gridImage: {
    width: '33%',
    aspectRatio: 1,
    borderWidth: 1,
    borderColor: '#eee',
  },
});
