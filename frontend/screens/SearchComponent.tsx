import React, { useState, useEffect } from 'react';
import { View, TextInput, FlatList, Text, StyleSheet, TouchableOpacity } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../services/api';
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
  nearUser?: boolean;
}

interface CommunityItem {
  communityId: string;
  name: string;
  capacity?: number;
}

type Props = {
  mode?: 'users' | 'turfs' | 'arenas';
};

const SearchComponent: React.FC<Props> = ({ mode = 'users' }) => {
  const navigation = useNavigation<NavigationProp>();
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Array<UserItem | OwnerItem | CommunityItem>>([]);
  const [userLocation, setUserLocation] = useState('');
  const [myCommunity, setMyCommunity] = useState<CommunityItem & { members?: any[]; role?: string; head?: any; capacity?: number } | null>(null);

  useEffect(() => {
    AsyncStorage.getItem('userLocation').then(loc => {
      if (loc) setUserLocation(loc.toLowerCase());
    });
  }, []);
  const [communityLoading, setCommunityLoading] = useState(false);
  const [newArenaName, setNewArenaName] = useState('');
  const [creating, setCreating] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // Load my community when arenas tab selected
  useEffect(() => {
    if (mode === 'arenas') {
      loadMyCommunity();
    }
  }, [mode]);

  const loadMyCommunity = async () => {
    try {
      setCommunityLoading(true);
      const token = await AsyncStorage.getItem('authToken');
      if (!token) return;
  const res = await api.get(`/community/mine`);
      if (res.data.success && res.data.community) {
        const c = res.data.community;
        const me = c.members?.find((m: any) => m.user?.userId);
        setMyCommunity({
          communityId: c.communityId,
          name: c.name,
          capacity: c.capacity,
          members: c.members,
          role: me?.role
        });
        setRenameValue(c.name);
      } else {
        setMyCommunity(null);
      }
    } catch (e) {
      console.log('Error loading my community', e);
    } finally {
      setCommunityLoading(false);
    }
  };

  const createCommunity = async () => {
    if (!newArenaName.trim()) return;
    try {
      setCreating(true);
      const token = await AsyncStorage.getItem('authToken');
  await api.post(`/community`, { name: newArenaName.trim() });
      setNewArenaName('');
      await loadMyCommunity();
    } catch (e:any) {
      console.log('Create arena error', e.response?.data || e.message);
    } finally {
      setCreating(false);
    }
  };

  const renameCommunity = async () => {
    if (!myCommunity) return;
    if (!renameValue.trim()) return;
    try {
      setRenaming(true);
      const token = await AsyncStorage.getItem('authToken');
  await api.patch(`/community/${myCommunity.communityId}/rename`, { name: renameValue.trim() });
      await loadMyCommunity();
    } catch (e:any) {
      console.log('Rename arena error', e.response?.data || e.message);
    } finally {
      setRenaming(false);
    }
  };

  const leaveCommunity = async () => {
    if (!myCommunity) return;
    try {
      setLeaving(true);
      const token = await AsyncStorage.getItem('authToken');
  await api.post(`/community/leave`, {});
      await loadMyCommunity();
    } catch (e:any) {
      console.log('Leave arena error', e.response?.data || e.message);
    } finally {
      setLeaving(false);
    }
  };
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
        const response = await api.get(`/user/search`, { params: { query } });
        setSuggestions(response.data.users || []);
      } else if (mode === 'turfs') {
        const response = await api.get(`/owner/search`, { params: { query, userLocation } });
        setSuggestions(response.data.owners || []);
      } else if (mode === 'arenas') {
        const response = await api.get(`/community/search`, { params: { query } });
        setSuggestions(response.data.communities || []);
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
        placeholder={
          mode === 'users'
            ? 'Search users by username'
            : mode === 'turfs'
              ? 'Search turfs (owners)'
              : 'Search turf arenas'
        }
        value={searchQuery}
        onChangeText={handleSearch}
      />
      {mode === 'arenas' && (
        <View style={styles.arenaSection}>
          {communityLoading ? (
            <Text style={styles.infoText}>Loading your arena...</Text>
          ) : myCommunity ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{myCommunity.name}</Text>
              <Text style={styles.metaText}>ID: {myCommunity.communityId}</Text>
              <Text style={styles.metaText}>Members: {myCommunity.members?.length} / {myCommunity.capacity}</Text>
              <Text style={styles.metaText}>Your Role: {myCommunity.role}</Text>
              {myCommunity.role === 'head' && (
                <View style={styles.renameRow}>
                  <TextInput
                    style={styles.renameInput}
                    value={renameValue}
                    onChangeText={setRenameValue}
                    placeholder="Rename arena"
                  />
                  <TouchableOpacity style={styles.smallBtn} onPress={renameCommunity} disabled={renaming}>
                    <Text style={styles.smallBtnText}>{renaming ? '...' : 'Rename'}</Text>
                  </TouchableOpacity>
                </View>
              )}
              {myCommunity.role !== 'head' && (
                <TouchableOpacity style={[styles.leaveBtn, leaving && { opacity: 0.6 }]} onPress={leaveCommunity} disabled={leaving}>
                  <Text style={styles.leaveBtnText}>{leaving ? 'Leaving...' : 'Leave Arena'}</Text>
                </TouchableOpacity>
              )}
              <View style={styles.membersList}>
                {myCommunity.members?.map((m: any) => (
                  <View key={m.user?.userId} style={styles.memberPill}>
                    <Text style={styles.memberPillText}>{m.user?.username} {m.role === 'head' ? '👑' : m.role === 'subadmin' ? '⭐' : ''}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Create Your Turf Arena</Text>
              <TextInput
                style={styles.renameInput}
                value={newArenaName}
                onChangeText={setNewArenaName}
                placeholder="Arena name"
              />
              <TouchableOpacity style={styles.createBtn} onPress={createCommunity} disabled={creating}>
                <Text style={styles.createBtnText}>{creating ? 'Creating...' : 'Create Arena'}</Text>
              </TouchableOpacity>
              <Text style={styles.helpText}>Once created, invite others from their profile via Invite to Turf Arena.</Text>
            </View>
          )}
        </View>
      )}
      {loading ? (
        <Text>Loading...</Text>
      ) : (
        <FlatList
          data={suggestions}
          keyExtractor={(item) => {
            if (mode === 'users') return (item as UserItem)._id;
            if (mode === 'turfs') return (item as OwnerItem).id;
            return (item as CommunityItem).communityId;
          }}
          renderItem={({ item }) => {
            if (mode === 'users') {
              const u = item as UserItem;
              return (
                <TouchableOpacity
                  style={styles.userItem}
                  onPress={() => navigation.navigate('UserProfile', { userId: u.userId || u._id, username: u.username })}
                >
                  <Text style={styles.username}>{u.username}</Text>
                </TouchableOpacity>
              );
            }
            if (mode === 'turfs') {
              const o = item as OwnerItem;
              const turfSuggestions = suggestions.filter(s => 'nearUser' in s || 'id' in s) as OwnerItem[];
              const idx = turfSuggestions.findIndex(s => s.id === o.id);
              const prevItem = turfSuggestions[idx - 1];
              const showNearHeader = idx === 0 && o.nearUser;
              const showOtherHeader = !o.nearUser && (idx === 0 || (prevItem && prevItem.nearUser));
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
                    style={styles.userItem}
                    onPress={() => navigation.navigate('TurfProfileView', { ownerId: o.id })}
                  >
                    <View>
                      <Text style={styles.username}>{o.turfName || o.username} {o.verified ? '✔️' : ''}</Text>
                      {o.turfName && <Text style={styles.subText}>@{o.username}</Text>}
                    </View>
                  </TouchableOpacity>
                </>
              );
            }
            // arenas
            const c = item as CommunityItem;
            return (
              <View style={styles.userItem}>
                <Text style={styles.username}>{c.name}</Text>
                <Text style={styles.subText}>ID: {c.communityId}</Text>
              </View>
            );
          }}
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
  arenaSection: { marginBottom: 16 },
  card: { backgroundColor: '#f5f7fa', padding: 14, borderRadius: 10, marginBottom: 16, borderWidth: 1, borderColor: '#dde3ea' },
  cardTitle: { fontSize: 16, fontWeight: '700', marginBottom: 6, color: '#222' },
  metaText: { fontSize: 12, color: '#555', marginBottom: 2 },
  renameRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  renameInput: { flex: 1, borderWidth: 1, borderColor: '#ccc', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 6, marginRight: 8, backgroundColor: '#fff' },
  smallBtn: { backgroundColor: '#007AFF', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 6 },
  smallBtnText: { color: '#fff', fontWeight: '600', fontSize: 12 },
  leaveBtn: { marginTop: 10, backgroundColor: '#c62828', paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  leaveBtnText: { color: '#fff', fontWeight: '600' },
  membersList: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10, gap: 6 },
  memberPill: { backgroundColor: '#e0ecff', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  memberPillText: { fontSize: 12, color: '#034c8c' },
  createBtn: { marginTop: 10, backgroundColor: '#007AFF', paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  createBtnText: { color: '#fff', fontWeight: '700' },
  helpText: { fontSize: 11, color: '#555', marginTop: 8, lineHeight: 14 },
  infoText: { fontSize: 13, color: '#444' },
  sectionHeader: { paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#f7f7f7', borderBottomWidth: 1, borderBottomColor: '#eee' },
  sectionHeaderText: { fontSize: 12, fontWeight: '700', color: '#888', textTransform: 'uppercase', letterSpacing: 0.5 },
});

export default SearchComponent;
