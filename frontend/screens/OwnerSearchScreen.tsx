import React, { useState, useEffect, useRef } from 'react';
import { SafeAreaView, View, Text, TextInput, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../services/api';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types/navigation';

 type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

 interface OwnerItem {
  id: string;
  username: string;
  turfName: string;
  phone: string;
  verified: boolean;
  nearUser?: boolean;
 }

const OwnerSearchScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<OwnerItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [userLocation, setUserLocation] = useState('');
  const mountedRef = useRef(true);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    AsyncStorage.getItem('userLocation').then(loc => {
      if (loc) setUserLocation(loc.toLowerCase());
    });
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      search(query);
    }, 300);
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
  }, [query]);

  const search = async (q: string) => {
    if (!q.trim()) {
      if (mountedRef.current) setResults([]);
      return;
    }
    if (mountedRef.current) setLoading(true);
    try {
      const res = await api.get(`/owner/search`, { params: { query: q, userLocation } });
      if (!mountedRef.current) return;
      setResults(res.data?.owners || []);
    } catch (e) {
      if (!mountedRef.current) return;
      setResults([]);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Search Owners</Text>
        <TouchableOpacity style={styles.closeButton} onPress={() => navigation.navigate('OwnerWelcome')}>
          <Text style={styles.closeText}>✕</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.searchBar}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search by owner username or turf name"
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
        />
        {loading && <ActivityIndicator size="small" color="#007AFF" style={styles.loader} />}
      </View>

      <FlatList
        data={results}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => {
          const prevItem = results[index - 1];
          const showNearHeader = index === 0 && item.nearUser;
          const showOtherHeader = !item.nearUser && (index === 0 || (prevItem && prevItem.nearUser));
          return (
            <>
              {showNearHeader && (
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionHeaderText}>📍 Near You</Text>
                </View>
              )}
              {showOtherHeader && (
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionHeaderText}>🌐 Other Locations</Text>
                </View>
              )}
              <TouchableOpacity
                style={styles.item}
                onPress={() => navigation.navigate('TurfProfileView', { ownerId: item.id })}
              >
                <View>
                  <Text style={styles.username}>{item.username} {item.verified ? '✔️' : ''}</Text>
                  <Text style={styles.turfName}>{item.turfName}</Text>
                </View>
              </TouchableOpacity>
            </>
          );
        }}
        ListEmptyComponent={!loading ? (
          <View style={styles.empty}><Text style={styles.emptyText}>No owners found</Text></View>
        ) : null}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#333' },
  closeButton: { padding: 8, borderRadius: 18, backgroundColor: '#f2f2f2' },
  closeText: { fontSize: 16, color: '#666' },
  searchBar: { paddingHorizontal: 20, paddingVertical: 12 },
  searchInput: {
    height: 40,
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    paddingHorizontal: 12,
    backgroundColor: '#fff',
  },
  loader: { position: 'absolute', right: 30, top: 20 },
  item: { paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  username: { fontSize: 16, fontWeight: '600', color: '#333' },
  turfName: { fontSize: 14, color: '#666', marginTop: 2 },
  empty: { alignItems: 'center', padding: 30 },
  emptyText: { color: '#999' },
  sectionHeader: { paddingHorizontal: 20, paddingVertical: 8, backgroundColor: '#f7f7f7', borderBottomWidth: 1, borderBottomColor: '#eee' },
  sectionHeaderText: { fontSize: 13, fontWeight: '700', color: '#888', textTransform: 'uppercase', letterSpacing: 0.5 },
});

export default OwnerSearchScreen;
