import React, { useState, useEffect } from 'react';
import { SafeAreaView, View, Text, TextInput, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { API_BASE_URL } from '../config/env';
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
 }

const OwnerSearchScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<OwnerItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      search(query);
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  const search = async (q: string) => {
    if (!q.trim()) {
      setResults([]);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/owner/search?query=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (res.ok) {
        setResults(data.owners || []);
      } else {
        setResults([]);
      }
    } catch (e) {
      setResults([]);
    } finally {
      setLoading(false);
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
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.item}
            onPress={() => navigation.navigate('TurfProfileView', { ownerId: item.id })}
          >
            <View>
              <Text style={styles.username}>{item.username} {item.verified ? '✔️' : ''}</Text>
              <Text style={styles.turfName}>{item.turfName}</Text>
            </View>
          </TouchableOpacity>
        )}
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
});

export default OwnerSearchScreen;
