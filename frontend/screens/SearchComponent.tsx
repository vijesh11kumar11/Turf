import React, { useState } from 'react';
import { View, TextInput, FlatList, Text, StyleSheet, TouchableOpacity } from 'react-native';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../config/env';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types/navigation';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

interface UserItem {
  _id: string;
  username: string;
  userId: string;
}

interface OwnerItem {
  id: string;
  username: string;
  turfName?: string;
  verified?: boolean;
}

type Props = {
  mode?: 'users' | 'turfs';
};

const SearchComponent: React.FC<Props> = ({ mode = 'users' }) => {
  const navigation = useNavigation<NavigationProp>();
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Array<UserItem | OwnerItem>>([]);
  const [loading, setLoading] = useState(false);

  const handleSearch = async (query: string) => {
    setSearchQuery(query);
    if (!query) {
      setSuggestions([]);
      return;
    }

    setLoading(true);
    try {
      if (mode === 'users') {
        const token = await AsyncStorage.getItem('authToken');
        const response = await axios.get(`${API_BASE_URL}/user/search?query=${encodeURIComponent(query)}`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        setSuggestions(response.data.users || []);
      } else {
        const response = await axios.get(`${API_BASE_URL}/owner/search?query=${encodeURIComponent(query)}`);
        setSuggestions(response.data.owners || []);
      }
    } catch (err) {
      console.error('Error fetching search results:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <TextInput
        style={styles.searchInput}
        placeholder={mode === 'users' ? 'Search users by username' : 'Search turfs (owners)'}
        value={searchQuery}
        onChangeText={handleSearch}
      />
      {loading ? (
        <Text>Loading...</Text>
      ) : (
        <FlatList
          data={suggestions}
          keyExtractor={(item) => (mode === 'users' ? (item as UserItem)._id : (item as OwnerItem).id)}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.userItem}
              onPress={() => {
                if (mode === 'users') {
                  const u = item as UserItem;
                  navigation.navigate('UserProfile', { userId: u.userId || u._id, username: u.username });
                } else {
                  const o = item as OwnerItem;
                  navigation.navigate('TurfProfileView', { ownerId: o.id });
                }
              }}
            >
              {mode === 'users' ? (
                <Text style={styles.username}>{(item as UserItem).username}</Text>
              ) : (
                <View>
                  <Text style={styles.username}>{(item as OwnerItem).turfName || (item as OwnerItem).username} {(item as OwnerItem).verified ? '✔️' : ''}</Text>
                  {(item as OwnerItem).turfName && (
                    <Text style={styles.subText}>@{(item as OwnerItem).username}</Text>
                  )}
                </View>
              )}
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
    backgroundColor: '#fff',
  },
  searchInput: {
    borderWidth: 1,
    padding: 10,
    borderRadius: 5,
    marginBottom: 20,
    borderColor: '#ccc',
  },
  userItem: {
    padding: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#ccc',
  },
  username: {
    fontSize: 16,
  },
  subText: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
});

export default SearchComponent;
