import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { useRoute, RouteProp, useNavigation } from '@react-navigation/native';
import { RootStackParamList } from '../types/navigation';
import ChatHeader from '../components/Chat/ChatHeader';
import MessageList from '../components/Chat/MessageList';
import MessageInput from '../components/Chat/MessageInput';
import { useChatMessages, type Message } from '../hooks/useChatMessages';


type ChatConversationRouteProp = RouteProp<RootStackParamList, 'ChatConversation'>;


interface ChatConversationScreenProps {
  navigation: any;
}


const ChatConversationScreen: React.FC<ChatConversationScreenProps> = ({ navigation }) => {
  const route = useRoute<ChatConversationRouteProp>();
  const { chatId, participantName } = route.params;
 
  const [newMessage, setNewMessage] = useState('');
  const { ownerId, messages, loading, sending, sendMessage } = useChatMessages(route.params.chatId);
  const flatListRef = useRef<any>(null);


  useEffect(() => {
    navigation.setOptions({
      title: participantName,
    });
  }, [participantName, navigation]);


  const onSend = useCallback(async () => {
    if (!newMessage.trim()) return;
    const cached = newMessage;
    setNewMessage('');
    const ok = await sendMessage(cached);
    if (!ok) {
      // Restore message if failed, preserving old behavior
      setNewMessage(cached);
    } else {
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [newMessage, sendMessage]);


  // Polling is handled inside hook; no change needed here


  const handleSharedPostPress = useCallback((postId: string) => {
    navigation.navigate('PostView', { postId });
  }, [navigation]);


  // Rendering moved into MessageList presentational component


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
      <ChatHeader title={participantName} onBack={() => navigation.goBack()} />
      <MessageList
        messages={messages}
        ownerId={ownerId}
        onSharedPostPress={handleSharedPostPress}
        listRef={flatListRef}
      />
      <MessageInput
        value={newMessage}
        onChangeText={setNewMessage}
        onSend={onSend}
        sending={sending}
      />
    </KeyboardAvoidingView>
  );
};


const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Styles used by presentational components were moved to those files, keeping visual parity
});


export default ChatConversationScreen;




