import React from 'react';
import { View, Text, TouchableOpacity, Image, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getImageUrl } from '../../utils/media';

interface SharedPostMessageProps {
  sharedPost: {
    _id: string;
    mediaUrl: string;
    ownerId: { username: string };
    turfId: { name: string };
    createdAt: string;
  };
  onPress: (id: string) => void;
}

const SharedPostMessage: React.FC<SharedPostMessageProps> = ({ sharedPost, onPress }) => {
  return (
    <TouchableOpacity style={styles.container} onPress={() => onPress(sharedPost._id)}>
      <View style={styles.headerRow}>
        <Ionicons name="share-outline" size={16} color="#666" />
        <Text style={styles.headerText}>Shared Post</Text>
      </View>
      <View style={styles.previewRow}>
        <Image
          source={{ uri: getImageUrl(sharedPost.mediaUrl) }}
          style={styles.image}
          resizeMode="cover"
        />
        <View style={styles.info}>
          <Text style={styles.title} numberOfLines={2}>Post by {sharedPost.ownerId.username}</Text>
          <Text style={styles.author}>from {sharedPost.turfId.name}</Text>
          <Text style={styles.date}>{new Date(sharedPost.createdAt).toLocaleDateString()}</Text>
        </View>
      </View>
      <View style={styles.footer}><Text style={styles.footerText}>Tap to view full post</Text></View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: { backgroundColor: '#f8f9fa', borderRadius: 12, overflow: 'hidden', marginBottom: 4 },
  headerRow: { flexDirection: 'row', alignItems: 'center', padding: 8, backgroundColor: '#e9ecef', borderBottomWidth: 1, borderBottomColor: '#dee2e6' },
  headerText: { fontSize: 12, color: '#666', marginLeft: 4, fontWeight: '500' },
  previewRow: { flexDirection: 'row', padding: 8 },
  image: { width: 60, height: 60, borderRadius: 8, backgroundColor: '#e9ecef', borderWidth: 1, borderColor: '#dee2e6' },
  info: { flex: 1, marginLeft: 12, justifyContent: 'space-between' },
  title: { fontSize: 14, fontWeight: '500', color: '#333', marginBottom: 4 },
  author: { fontSize: 12, color: '#666', marginBottom: 2 },
  date: { fontSize: 11, color: '#999' },
  footer: { padding: 8, borderTopWidth: 1, borderTopColor: '#dee2e6', alignItems: 'center' },
  footerText: { fontSize: 11, color: '#007AFF', fontWeight: '500' },
});

export default React.memo(SharedPostMessage);
