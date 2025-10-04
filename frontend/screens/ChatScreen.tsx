import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Image,
  ActivityIndicator,
  Modal,
} from 'react-native';
// Removed animated loader for media send per user request
import { useRoute, useNavigation } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../services/api';
import resolveMediaUrl from '../utils/media';
import * as ImagePicker from 'expo-image-picker';
import { appendFormFile } from '../utils/upload';
import MessageItem from '../components/Chat/MessageItem';
import { Video, ResizeMode } from 'expo-av';

interface Message {
  _id: string;
  sender: {
    userId: string;
    username: string;
    profilePhoto?: string;
  };
  receiver: {
    userId: string;
    username: string;
    profilePhoto?: string;
  };
  message?: string;
  messageType: 'text' | 'sharedPost' | 'media';
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'file';
  sharedPost?: {
    _id: string;
    caption: string;
    imageUrl: string;
    user: {
      userId: string;
      username: string;
      profilePhoto?: string;
    };
    createdAt: string;
  };
  isRead: boolean;
  createdAt: string;
}

interface RouteParams {
  userId: string;
  username: string;
}

const ChatScreen: React.FC = () => {
  const route = useRoute();
  const navigation = useNavigation();
  const safeBackFromChat = () => {
    // If there is history, go back; otherwise, go to messages list screen
    if ((navigation as any).canGoBack && (navigation as any).canGoBack()) {
      (navigation as any).goBack();
    } else {
      (navigation as any).navigate('ChatList');
    }
  };
  const routeParams = (route as any)?.params as Partial<RouteParams> | undefined;
  const otherUserId = routeParams?.userId ?? null;
  const otherUsername = routeParams?.username ?? '';
  
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(!!otherUserId);
  // Only track loader for media; text messages send without overlay
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const flatListRef = useRef<FlatList>(null);
  const [mediaPreview, setMediaPreview] = useState<{ uri: string; type: 'image'|'video'; size?: number } | null>(null);
  // Removed sendingMedia state & animated spinner per request (no loader for videos or posts)

  useEffect(() => {
    fetchCurrentUser();
    if (!otherUserId) return; // wait for a chat to be selected
    fetchMessages();
    // Set up polling for new messages (simple approach)
    const interval = setInterval(fetchMessages, 3000);
    return () => clearInterval(interval);
  }, [otherUserId]);

  useEffect(() => {
    // Auto-scroll to bottom when new messages arrive
    if (messages.length > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages]);

  const fetchCurrentUser = async () => {
    try {
      const token = await AsyncStorage.getItem('authToken');
      const response = await api.get(`/user/profile`);

      if (response.data.success) {
        setCurrentUserId(response.data.user.userId);
      }
    } catch (error) {
      console.error('Error fetching current user:', error);
    }
  };

  const fetchMessages = async () => {
    if (!otherUserId) return;
    try {
      const token = await AsyncStorage.getItem('authToken');
      const response = await api.get(`/user/messages/chat/${otherUserId}`);

      if (response.data.success) {
        const msgs = response.data.messages || [];
        const mediaCt = msgs.filter((m: any) => m.messageType === 'media').length;
        const postCt = msgs.filter((m: any) => m.messageType === 'sharedPost').length;
        console.log('[diag:fetchMessages] total=%d media=%d sharedPost=%d first=%s last=%s',
          msgs.length,
          mediaCt,
          postCt,
          msgs[0]?.createdAt || 'n/a',
          msgs[msgs.length-1]?.createdAt || 'n/a'
        );
        if (mediaCt && msgs[0]) {
          const sampleMedia = msgs.find((m: any) => m.messageType === 'media');
          if (sampleMedia) console.log('[diag:sampleMediaMessage]', sampleMedia);
        }
        setMessages(msgs);
      }
    } catch (error: any) {
      const serverMsg = error?.response?.data?.error;
      if (error.response?.status === 403) {
        Alert.alert('Cannot Chat', serverMsg || 'You need to be connected with this user to send messages.');
        navigation.goBack();
      } else if (error.response?.status === 404) {
        Alert.alert('Not Found', serverMsg || 'User not found. Please re-open the chat or re-login.');
      } else if (error.response?.status === 401) {
        Alert.alert('Session expired', 'Please login again.');
      } else {
        console.error('Error fetching messages:', error);
      }
    } finally {
      setLoading(false);
    }
  };

  const sendMessage = async () => {
    if (!newMessage.trim() || !otherUserId) return;
    const text = newMessage.trim();
    // optimistic
    const optimistic: Message = {
      _id: `optimistic-${Date.now()}`,
      sender: { userId: currentUserId || 'me', username: 'Me' },
      receiver: { userId: otherUserId, username: otherUsername },
      message: text,
      messageType: 'text',
      isRead: false,
      createdAt: new Date().toISOString(),
    } as any;
    setMessages((prev) => [...prev, optimistic]);
    setNewMessage('');
    try {
      const token = await AsyncStorage.getItem('authToken');
      const response = await api.post(
        `/user/messages/send`,
        {
          receiverUserId: otherUserId,
          message: text,
        }
      );

      if (response.data.success) {
        fetchMessages();
      }
    } catch (error: any) {
      const serverMsg = error?.response?.data?.error;
      if (error.response?.status === 403) {
        Alert.alert('Cannot Send Message', serverMsg || 'You need to be connected with this user to send messages.');
      } else if (error.response?.status === 404) {
        Alert.alert('Error', serverMsg || 'User not found. Please try again.');
      } else if (error.response?.status === 401) {
        Alert.alert('Session expired', 'Please login again.');
      } else {
        console.error('Error sending message:', error);
        Alert.alert('Error', serverMsg || 'Failed to send message');
      }
      // rollback the optimistic item
      setMessages((prev) => prev.filter((m) => !m._id.startsWith('optimistic-')));
    } finally {
      // no-op: we do not show loader for text
    }
  };

  const pickMedia = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== 'granted') return;
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.All, quality: 0.8, allowsMultipleSelection: false });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0] as any;
      // Expo Image Picker on native includes fileSize; on web it may not
      const size = asset.fileSize || asset.size;
      const type = asset.type === 'video' ? 'video' : 'image';
      if (size && size > 50 * 1024 * 1024) {
        Alert.alert('Too large', 'Please select a file smaller than 50 MB.');
        return;
      }
      setMediaPreview({ uri: asset.uri, type, size });
    } catch (e) {
      console.error('Pick media error:', e);
    }
  };

  const sendSelectedMedia = async () => {
    if (!mediaPreview || !otherUserId) return;
    // Close preview immediately; send silently without loader
    const selected = mediaPreview;
    setMediaPreview(null);
    try {
  const form = new FormData();
  form.append('receiverUserId', otherUserId);
  const mime = selected.type === 'video' ? 'video/mp4' : 'image/jpeg';
  // Include a proper extension so the backend static whitelist (by extension) allows access
  const ext = mime === 'video/mp4' ? '.mp4' : '.jpg';
  const fileName = `chat-media-${Date.now()}${ext}`;
  await appendFormFile(form, 'media', selected.uri, { name: fileName, type: mime });
      const resp = await api.post('/user/messages/send-media', form);
      console.log('[diag:sendSelectedMedia] status', resp.status, 'data', resp.data);
      fetchMessages();
    } catch (e: any) {
      console.error('Error sending media:', e);
      Alert.alert('Error', e?.response?.data?.error || 'Failed to send media');
    }
  };

  const renderMessage = ({ item }: { item: Message }) => {
    const isOwnMessage = item.sender.userId === currentUserId;
    const timeStr = new Date(item.createdAt).toISOString();
    const isMediaMsg = item.messageType === 'media' || !!item.mediaUrl;
    const body = item.messageType === 'sharedPost' && (item as any).sharedPost ? (
      <TouchableOpacity
        onPress={() => (navigation as any).navigate('UserProfile', { userId: (item as any).sharedPost.user.userId, postId: (item as any).sharedPost._id })}
        style={styles.sharedPostContainer}
      >
        <Image source={{ uri: resolveMediaUrl((item as any).sharedPost.imageUrl) }} style={styles.sharedPostImage} resizeMode="cover" />
        <View style={styles.sharedPostInfo}>
          <Text style={styles.sharedPostCaption} numberOfLines={2}>{(item as any).sharedPost.caption}</Text>
          <Text style={styles.sharedPostUser}>@{(item as any).sharedPost.user.username}</Text>
        </View>
      </TouchableOpacity>
    ) : isMediaMsg ? (
      item.mediaType === 'video' ? (
        <Video
          source={{ uri: resolveMediaUrl(item.mediaUrl ?? '') as string }}
          style={{ width: 220, height: 220, borderRadius: 16, backgroundColor: '#000' }}
          useNativeControls
          resizeMode={ResizeMode.CONTAIN}
          shouldPlay={false}
        />
      ) : (
        <View>
          <Image source={{ uri: resolveMediaUrl(item.mediaUrl || '') as string }} style={{ width: 220, height: 220, borderRadius: 16 }} resizeMode="cover" />
          {/* Download button for opposite user (web only) */}
          {!isOwnMessage && Platform.OS === 'web' && (
            <TouchableOpacity
              style={styles.downloadBtn}
              onPress={() => {
                const url = resolveMediaUrl(item.mediaUrl || '') as string;
                const basename = (url.split('?')[0].split('#')[0].split('/').pop() || 'image').replace(/[^A-Za-z0-9._-]/g, '');
                const a = document.createElement('a');
                a.href = url;
                a.download = basename || 'image.jpg';
                a.click();
              }}
            >
              <Text style={{ color: '#fff', fontWeight: '600' }}>Download</Text>
            </TouchableOpacity>
          )}
        </View>
      )
    ) : (
      <Text style={[styles.messageText, isOwnMessage ? styles.ownMessageText : styles.otherMessageText]}>{item.message}</Text>
    );

    return (
      <MessageItem isOwn={!!isOwnMessage} timestamp={timeStr} kind={isMediaMsg ? 'media' : (item.messageType === 'sharedPost' ? 'post' : 'text')}>
        {body}
      </MessageItem>
    );
  };

  const LoadingSpinner = () => (
    <View style={styles.loadingContainer}>
      {/* Simple football-like spinner using text rotation */}
      <ActivityIndicator size="small" color="#007AFF" />
      <Text style={{ marginTop: 8 }}>Loading...</Text>
    </View>
  );

  // Fallback UI when no chat params provided (e.g., web reload on Chat route)
  if (!otherUserId) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }] }>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Text style={styles.backButton}>←</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Messages</Text>
          <View style={styles.headerSpacer} />
        </View>
        <View style={{ padding: 24 }}>
          <Text style={{ fontSize: 16, color: '#555' }}>No chat selected. Please open a conversation from your messages list.</Text>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView 
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={safeBackFromChat}>
          <Text style={styles.backButton}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{otherUsername}</Text>
        <View style={styles.headerSpacer} />
      </View>

      {/* Initial loading overlay for chat fetch */}
      {loading && messages.length === 0 && (
        <View style={styles.initialLoaderOverlay}>
          <ActivityIndicator size="large" color="#007AFF" />
          <Text style={{ marginTop: 8, color: '#333' }}>Loading chat…</Text>
        </View>
      )}

      {/* Messages List */}
      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item._id}
        renderItem={renderMessage}
        style={styles.messagesList}
        contentContainerStyle={styles.messagesContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={loading ? <LoadingSpinner /> : (
          <View style={{ alignItems: 'center', padding: 24 }}>
            <Text>Start your conversation</Text>
          </View>
        )}
      />

      {/* Message Input */}
      <View style={styles.inputContainer}>
        <TextInput
          style={styles.textInput}
          value={newMessage}
          onChangeText={setNewMessage}
          placeholder="Type a message..."
          multiline
          maxLength={500}
        />
        <TouchableOpacity style={[styles.sendButton, styles.sendButtonActive]} onPress={pickMedia}>
          <Text style={styles.sendButtonText}>+</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.sendButton,
            newMessage.trim() ? styles.sendButtonActive : styles.sendButtonInactive
          ]}
          onPress={sendMessage}
          disabled={!newMessage.trim()}
        >
          <Text style={styles.sendButtonText}>Send</Text>
        </TouchableOpacity>
      </View>

      {/* Media preview modal with a Send button */}
      <Modal visible={!!mediaPreview} transparent animationType="slide" onRequestClose={() => setMediaPreview(null)}>
        <View style={styles.previewBackdrop}>
          <View style={styles.previewCard}>
            <Text style={styles.previewTitle}>Preview</Text>
            {mediaPreview?.type === 'image' ? (
              <Image source={{ uri: mediaPreview.uri }} style={{ width: 260, height: 260, borderRadius: 12 }} />
            ) : (
              <Text style={{ marginVertical: 24 }}>[Video selected]</Text>
            )}
            <View style={{ flexDirection: 'row', marginTop: 16 }}>
              <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#ccc' }]} onPress={() => setMediaPreview(null)}>
                <Text>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#007AFF' }]} onPress={sendSelectedMedia}>
                <Text style={{ color: '#fff' }}>Send</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Loader for media sending removed per request */}
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center'
  },
  previewCard: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    width: 320,
    alignItems: 'center'
  },
  previewTitle: { fontSize: 16, fontWeight: '600', marginBottom: 8 },
  actionBtn: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8, marginHorizontal: 8 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    paddingTop: 50, // Account for status bar
  },
  backButton: {
    fontSize: 24,
    color: '#007AFF',
    fontWeight: 'bold',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  headerSpacer: {
    width: 24,
  },
  messagesList: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  messagesContent: {
    padding: 16,
  },
  messageContainer: {
    marginVertical: 4,
    maxWidth: '80%',
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  ownMessage: {
    alignSelf: 'flex-end',
    backgroundColor: '#007AFF',
  },
  otherMessage: {
    alignSelf: 'flex-start',
    backgroundColor: '#e9ecef',
  },
  messageText: {
    fontSize: 16,
    lineHeight: 20,
  },
  ownMessageText: {
    color: '#fff',
  },
  otherMessageText: {
    color: '#333',
  },
  messageTime: {
    fontSize: 12,
    marginTop: 4,
  },
  ownMessageTime: {
    color: 'rgba(255, 255, 255, 0.7)',
    textAlign: 'right',
  },
  otherMessageTime: {
    color: '#666',
  },
  readStatus: {
    color: 'rgba(255, 255, 255, 0.7)',
  },
  inputContainer: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
    alignItems: 'flex-end',
  },
  textInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    maxHeight: 100,
    fontSize: 16,
    backgroundColor: '#f8f9fa',
  },
  sendButton: {
    marginLeft: 12,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  sendButtonActive: {
    backgroundColor: '#007AFF',
  },
  sendButtonInactive: {
    backgroundColor: '#ccc',
  },
  sendButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  sharedPostContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    maxWidth: 250,
  },
  sharedPostImage: {
    width: '100%',
    height: 200,
  },
  sharedPostInfo: {
    padding: 12,
  },
  sharedPostCaption: {
    fontSize: 14,
    color: '#333',
    marginBottom: 4,
    fontWeight: '500',
  },
  sharedPostUser: {
    fontSize: 12,
    color: '#666',
    fontWeight: 'bold',
  },
  downloadBtn: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  overlayLoader: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9999,
    // Elevation for Android to ensure overlay is above other elements
    elevation: 10
  },
  initialLoaderOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 100,
    bottom: 80,
    backgroundColor: 'transparent',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
});

export default ChatScreen;
