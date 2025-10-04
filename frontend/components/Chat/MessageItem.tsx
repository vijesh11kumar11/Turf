import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

interface MessageItemProps {
  isOwn: boolean;
  children: React.ReactNode;
  timestamp: string;
  kind?: 'text' | 'media' | 'post';
}

const MessageItem: React.FC<MessageItemProps> = ({ isOwn, children, timestamp, kind = 'text' }) => {
  const isMedia = kind === 'media';
  return (
    <View style={[styles.messageContainer, isOwn ? styles.ownMessage : styles.otherMessage]}>
      <View style={[
        styles.messageBubble,
        isMedia ? styles.mediaBubble : (isOwn ? styles.ownBubble : styles.otherBubble)
      ]}>
        {children}
        <Text style={[styles.messageTime, isMedia ? styles.mediaTime : (isOwn ? styles.ownMessageTime : styles.otherMessageTime)]}>
          {new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  messageContainer: { marginVertical: 4 },
  ownMessage: { alignItems: 'flex-end' },
  otherMessage: { alignItems: 'flex-start' },
  messageBubble: { maxWidth: '80%', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
  ownBubble: { backgroundColor: '#007AFF', borderBottomRightRadius: 4 },
  otherBubble: { backgroundColor: '#E5E5EA', borderBottomLeftRadius: 4 },
  mediaBubble: { backgroundColor: 'transparent', paddingHorizontal: 0, paddingVertical: 0 },
  messageTime: { fontSize: 12 },
  ownMessageTime: { color: 'rgba(255,255,255,0.7)', textAlign: 'right' },
  otherMessageTime: { color: '#666' },
  mediaTime: { color: '#666', marginTop: 6, textAlign: 'right' },
});

export default React.memo(MessageItem);
