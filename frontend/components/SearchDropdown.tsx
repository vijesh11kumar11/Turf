import React, { useState, useEffect } from 'react';
import {
  View,
  TextInput,
  TouchableOpacity,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { API_BASE_URL } from '../config/env';


interface Owner {
  id: string;
  username: string;
  turfName: string;
  phone: string;
  verified: boolean;
}


interface SearchDropdownProps {
  onSelectOwner: (owner: Owner) => void;
  placeholder?: string;
  style?: any;
}


const SearchDropdown: React.FC<SearchDropdownProps> = ({
  onSelectOwner,
  placeholder = "Search verified owners...",
  style,
}) => {
  const [query, setQuery] = useState('');
  const [owners, setOwners] = useState<Owner[]>([]);
  const [loading, setLoading] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);


  const searchOwners = async (searchQuery: string) => {
    if (!searchQuery.trim()) {
      setOwners([]);
      setShowDropdown(false);
      return;
    }


    setLoading(true);
    try {
      const response = await fetch(
        `${API_BASE_URL}/owner/search?query=${encodeURIComponent(searchQuery)}`
      );
      const data = await response.json();
     
      if (response.ok) {
        setOwners(data.owners || []);
        setShowDropdown(true);
      } else {
        console.error('Search error:', data.error);
        setOwners([]);
      }
    } catch (error) {
      console.error('Network error:', error);
      setOwners([]);
    } finally {
      setLoading(false);
    }
  };


  useEffect(() => {
    const timeoutId = setTimeout(() => {
      searchOwners(query);
    }, 300); // Debounce search


    return () => clearTimeout(timeoutId);
  }, [query]);


  const handleSelectOwner = (owner: Owner) => {
    setQuery(`${owner.username} - ${owner.turfName}`);
    setShowDropdown(false);
    onSelectOwner(owner);
  };


  const renderOwnerItem = ({ item }: { item: Owner }) => (
    <TouchableOpacity
      style={styles.dropdownItem}
      onPress={() => handleSelectOwner(item)}
    >
      <View style={styles.ownerInfo}>
        <Text style={styles.username}>{item.username}</Text>
        <Text style={styles.turfName}>{item.turfName}</Text>
        {item.verified && (
          <Text style={styles.verifiedBadge}>✓ Verified</Text>
        )}
      </View>
    </TouchableOpacity>
  );


  return (
    <View style={[styles.container, style]}>
      <View style={styles.inputContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder={placeholder}
          value={query}
          onChangeText={setQuery}
          onFocus={() => {
            if (owners.length > 0) {
              setShowDropdown(true);
            }
          }}
        />
        {loading && (
          <ActivityIndicator
            size="small"
            color="#007AFF"
            style={styles.loadingIndicator}
          />
        )}
      </View>
     
      {showDropdown && owners.length > 0 && (
        <View style={styles.dropdown}>
          <FlatList
            data={owners}
            renderItem={renderOwnerItem}
            keyExtractor={(item) => item.id}
            style={styles.dropdownList}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          />
        </View>
      )}
    </View>
  );
};


const styles = StyleSheet.create({
  container: {
    position: 'relative',
    zIndex: 1000,
  },
  inputContainer: {
    position: 'relative',
  },
  searchInput: {
    height: 40,
    borderColor: '#ccc',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingRight: 40,
    backgroundColor: '#fff',
    fontSize: 16,
  },
  loadingIndicator: {
    position: 'absolute',
    right: 12,
    top: 12,
  },
  dropdown: {
    position: 'absolute',
    top: 45,
    left: 0,
    right: 0,
    backgroundColor: '#fff',
    borderColor: '#ccc',
    borderWidth: 1,
    borderRadius: 8,
    maxHeight: 200,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    zIndex: 1001,
  },
  dropdownList: {
    maxHeight: 200,
  },
  dropdownItem: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  ownerInfo: {
    flexDirection: 'column',
  },
  username: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  turfName: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  verifiedBadge: {
    fontSize: 12,
    color: '#28a745',
    fontWeight: '500',
  },
});


export default SearchDropdown;




