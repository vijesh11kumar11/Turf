import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import axios from 'axios';
import { useRoute, RouteProp } from '@react-navigation/native';
import { API_BASE_URL } from '../config/env';
import { RootStackParamList } from '../types/navigation';

type TurfProfileRouteProp = RouteProp<RootStackParamList, 'TurfProfileView'>;

const TurfProfileViewScreen = () => {
  const route = useRoute<TurfProfileRouteProp>();
  const { ownerId } = route.params;

  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = async () => {
    try {
      const res = await axios.get(`${API_BASE_URL}/turf/${ownerId}/profile`);
      setProfile(res.data);
    } catch (err) {
      console.error('Error fetching profile:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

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
      {/* TOP */}
      <View style={styles.header}>
        <Image source={{ uri: profile.logo }} style={styles.logo} />
        <Text style={styles.turfName}>
          {profile.turfName} {profile.isVerified && '✔️'}
        </Text>

        <View style={styles.statsRow}>
          <Text style={styles.statText}>Posts: {profile.posts.length}</Text>
          <Text style={styles.statText}>Followers: {profile.followers}</Text>
          <Text style={styles.statText}>Following: {profile.following}</Text>
        </View>

        {profile.isOwnProfile ? (
          <TouchableOpacity style={styles.button}>
            <Text>Edit Profile</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.button}>
            <Text>{profile.isFollowing ? 'Unfollow' : 'Follow'}</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* BIO SECTION */}
      <View style={styles.bioSection}>
        <Text>📍 {profile.location}</Text>
        <Text>🕒 {profile.timings}</Text>
        <Text>🛠️ Facilities: {profile.facilities.join(', ')}</Text>
      </View>

      {/* POSTS GRID */}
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
  gridImage: {
    width: '33%',
    aspectRatio: 1,
    borderWidth: 1,
    borderColor: '#eee',
  },
});
