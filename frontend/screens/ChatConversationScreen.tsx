import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Image,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRoute, RouteProp, useNavigation } from '@react-navigation/native';
import { API_BASE_URL } from '../config/env';
import { RootStackParamList } from '../types/navigation';


type ChatConversationRouteProp = RouteProp<RootStackParamList, 'ChatConversation'>;


interface Message {
  _id: string;
  sender: {
    _id: string;
    username: string;
  };
  content: string;
  messageType: 'text' | 'shared_post';
  sharedPost?: {
    _id: string;
    mediaUrl: string;
    mediaType: 'image' | 'video';
    ownerId: {
      _id: string;
      username: string;
      profilePicture?: string;
      turf?: {
        logo?: string;
      };
    };
    turfId: {
      _id: string;
      name: string;
    };
    createdAt: string;
  };
  timestamp: string;
  read: boolean;
}


interface ChatConversationScreenProps {
  navigation: any;
}


const ChatConversationScreen: React.FC<ChatConversationScreenProps> = ({ navigation }) => {
  const route = useRoute<ChatConversationRouteProp>();
  const { chatId, participantName } = route.params;
 
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const flatListRef = useRef<FlatList>(null);


  useEffect(() => {
    const getOwnerId = async () => {
      const id = await AsyncStorage.getItem('ownerId');
      setOwnerId(id);
    };
    getOwnerId();
  }, []);


  useEffect(() => {
    navigation.setOptions({
      title: participantName,
    });
  }, [participantName, navigation]);


  // Helper function to construct proper image URL
  const getImageUrl = (mediaUrl: string | undefined) => {
    if (!mediaUrl) {
      return 'https://via.placeholder.com/60/cccccc/ffffff?text=IMG';
    }
   
    // If it's already a complete URL, use it as is
    if (mediaUrl.startsWith('http://') || mediaUrl.startsWith('https://')) {
      return mediaUrl;
    }
   
    // If it starts with /uploads, prepend base URL
    if (mediaUrl.startsWith('/uploads/')) {
      return `${API_BASE_URL}${mediaUrl}`;
    }
   
    // If it doesn't start with /uploads, add it
    if (mediaUrl.startsWith('uploads/')) {
      return `${API_BASE_URL}/${mediaUrl}`;
    }
   
    // Default case - assume it's a filename and needs full path
    return `${API_BASE_URL}/uploads/${mediaUrl}`;
  };


  const fetchMessages = async () => {
    if (!ownerId || !chatId) return;
   
    try {
      const response = await axios.get(`${API_BASE_URL}/chat/${ownerId}/chat/${chatId}/messages`);
      if (__DEV__) {
        console.log('Fetched messages:', response.data.messages?.length || 0);
        console.log('Full API response:', JSON.stringify(response.data, null, 2));
       
        // Log shared posts specifically
        const sharedPosts = response.data.messages?.filter((msg: any) => msg.messageType === 'shared_post') || [];
        if (sharedPosts.length > 0) {
          console.log('Found shared posts:', sharedPosts.length);
          sharedPosts.forEach((post: any, index: number) => {
            console.log(`Shared post ${index + 1}:`, JSON.stringify(post.sharedPost, null, 2));
            console.log(`Original MediaUrl: "${post.sharedPost?.mediaUrl}"`);
            console.log(`Constructed image URL: "${getImageUrl(post.sharedPost?.mediaUrl)}"`);
          });
        }
      }
      setMessages(response.data.messages || []);
    } catch (error) {
      console.error('Error fetching messages:', error);
    } finally {
      setLoading(false);
    }
  };


  const sendMessage = async () => {
    if (!newMessage.trim() || !ownerId || !chatId || sending) return;
   
    const messageContent = newMessage.trim();
    setNewMessage('');
    setSending(true);
   
    try {
      const response = await axios.post(`${API_BASE_URL}/chat/${ownerId}/chat/${chatId}/message`, {
        content: messageContent
      });
     
      if (response.data.success) {
        // Add the new message to the list
        const newMsg = response.data.message;
        setMessages(prev => [...prev, {
          ...newMsg,
          sender: { _id: ownerId, username: 'You' }
        }]);
       
        // Scroll to bottom
        setTimeout(() => {
          flatListRef.current?.scrollToEnd({ animated: true });
        }, 100);
      }
    } catch (error) {
      console.error('Error sending message:', error);
      setNewMessage(messageContent); // Restore message on error
    } finally {
      setSending(false);
    }
  };


  useEffect(() => {
    if (ownerId) {
      fetchMessages();
     
      // Set up polling for new messages (every 3 seconds)
      const interval = setInterval(fetchMessages, 3000);
      return () => clearInterval(interval);
    }
  }, [ownerId, chatId]);


  const handleSharedPostPress = (sharedPost: any) => {
    // Navigate to PostView screen with the shared post
    navigation.navigate('PostView', { postId: sharedPost._id });
  };


  const renderMessage = ({ item }: { item: Message }) => {
    const isOwnMessage = item.sender._id === ownerId;
   
    // Debug logging for shared posts
    if (__DEV__ && item.messageType === 'shared_post' && item.sharedPost) {
      console.log('Rendering shared post with mediaUrl:', item.sharedPost.mediaUrl);
      console.log('Constructed image URL:', getImageUrl(item.sharedPost.mediaUrl));
      console.log('API_BASE_URL:', API_BASE_URL);
      console.log('Full shared post object:', JSON.stringify(item.sharedPost, null, 2));
    }
   
    return (
      <View style={[
        styles.messageContainer,
        isOwnMessage ? styles.ownMessage : styles.otherMessage
      ]}>
        <View style={[
          styles.messageBubble,
          isOwnMessage ? styles.ownBubble : styles.otherBubble
        ]}>
          {item.messageType === 'shared_post' && item.sharedPost ? (
            <TouchableOpacity
              style={styles.sharedPostContainer}
              onPress={() => handleSharedPostPress(item.sharedPost!)}
            >
              <View style={styles.sharedPostHeader}>
                <Ionicons name="share-outline" size={16} color="#666" />
                <Text style={styles.sharedPostLabel}>Shared Post</Text>
              </View>
             
              <View style={styles.sharedPostPreview}>
                <Image
                  source={{
                    uri: getImageUrl(item.sharedPost.mediaUrl)
                  }}
                  style={styles.sharedPostImage}
                  resizeMode="cover"
                  onError={(error) => {
                    if (__DEV__) {
                      console.log('Failed to load shared post image:');
                      console.log('Original mediaUrl:', item.sharedPost?.mediaUrl);
                      console.log('Constructed URL:', getImageUrl(item.sharedPost?.mediaUrl));
                      console.log('Error details:', error.nativeEvent);
                    }
                  }}
                  onLoad={() => {
                    if (__DEV__) {
                      console.log('Successfully loaded image:', getImageUrl(item.sharedPost?.mediaUrl));
                    }
                  }}
                />
                <View style={styles.sharedPostInfo}>
                  <Text style={styles.sharedPostTitle} numberOfLines={2}>
                    Post by {item.sharedPost.ownerId.username}
                  </Text>
                  <Text style={styles.sharedPostAuthor}>
                    from {item.sharedPost.turfId.name}
                  </Text>
                  <Text style={styles.sharedPostDate}>
                    {new Date(item.sharedPost.createdAt).toLocaleDateString()}
                  </Text>
                </View>
              </View>
             
              <View style={styles.sharedPostFooter}>
                <Text style={styles.sharedPostTapText}>Tap to view full post</Text>
              </View>
            </TouchableOpacity>
          ) : (
            <Text style={[
              styles.messageText,
              isOwnMessage ? styles.ownMessageText : styles.otherMessageText
            ]}>
              {item.content}
            </Text>
          )}
         
          <Text style={[
            styles.messageTime,
            isOwnMessage ? styles.ownMessageTime : styles.otherMessageTime
          ]}>
            {new Date(item.timestamp).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit'
            })}
          </Text>
        </View>
      </View>
    );
  };


  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }


  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {/* Header with Back Button */}
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.backButton} 
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backButtonText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{participantName}</Text>
        <View style={styles.headerSpacer} />
      </View>

      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item._id}
        renderItem={renderMessage}
        style={styles.messagesList}
        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>Start your conversation</Text>
          </View>
        }
      />
     
      <View style={styles.inputContainer}>
        <TextInput
          style={styles.textInput}
          value={newMessage}
          onChangeText={setNewMessage}
          placeholder="Type a message..."
          multiline
          maxLength={500}
        />
        <TouchableOpacity
          style={[styles.sendButton, (!newMessage.trim() || sending) && styles.sendButtonDisabled]}
          onPress={sendMessage}
          disabled={!newMessage.trim() || sending}
        >
          {sending ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Text style={styles.sendButtonText}>📤</Text>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
};


const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
    paddingTop: 50,
  },
  backButton: {
    padding: 8,
  },
  backButtonText: {
    fontSize: 16,
    color: '#007AFF',
    fontWeight: '500',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  headerSpacer: {
    width: 60,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  messagesList: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  messageContainer: {
    marginVertical: 4,
  },
  ownMessage: {
    alignItems: 'flex-end',
  },
  otherMessage: {
    alignItems: 'flex-start',
  },
  messageBubble: {
    maxWidth: '80%',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  ownBubble: {
    backgroundColor: '#007AFF',
    borderBottomRightRadius: 4,
  },
  otherBubble: {
    backgroundColor: '#E5E5EA',
    borderBottomLeftRadius: 4,
  },
  messageText: {
    fontSize: 16,
    marginBottom: 4,
  },
  ownMessageText: {
    color: '#fff',
  },
  otherMessageText: {
    color: '#000',
  },
  messageTime: {
    fontSize: 12,
  },
  ownMessageTime: {
    color: 'rgba(255,255,255,0.7)',
    textAlign: 'right',
  },
  otherMessageTime: {
    color: '#666',
  },
  inputContainer: {
    flexDirection: 'row',
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#E5E5EA',
    alignItems: 'flex-end',
  },
  textInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#E5E5EA',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 8,
    maxHeight: 100,
    fontSize: 16,
  },
  sendButton: {
    backgroundColor: '#007AFF',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: '#ccc',
  },
  sendButtonText: {
    fontSize: 18,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 60,
  },
  emptyText: {
    fontSize: 16,
    color: '#666',
  },
  // Shared post styles
  sharedPostContainer: {
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 4,
  },
  sharedPostHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    backgroundColor: '#e9ecef',
    borderBottomWidth: 1,
    borderBottomColor: '#dee2e6',
  },
  sharedPostLabel: {
    fontSize: 12,
    color: '#666',
    marginLeft: 4,
    fontWeight: '500',
  },
  sharedPostPreview: {
    flexDirection: 'row',
    padding: 8,
  },
  sharedPostImage: {
    width: 60,
    height: 60,
    borderRadius: 8,
    backgroundColor: '#e9ecef',
    borderWidth: 1,
    borderColor: '#dee2e6',
  },
  sharedPostInfo: {
    flex: 1,
    marginLeft: 12,
    justifyContent: 'space-between',
  },
  sharedPostTitle: {
    fontSize: 14,
    fontWeight: '500',
    color: '#333',
    marginBottom: 4,
  },
  sharedPostAuthor: {
    fontSize: 12,
    color: '#666',
    marginBottom: 2,
  },
  sharedPostDate: {
    fontSize: 11,
    color: '#999',
  },
  sharedPostFooter: {
    padding: 8,
    borderTopWidth: 1,
    borderTopColor: '#dee2e6',
    alignItems: 'center',
  },
  sharedPostTapText: {
    fontSize: 11,
    color: '#007AFF',
    fontWeight: '500',
  },
});


export default ChatConversationScreen;




