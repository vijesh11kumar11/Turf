import React, { useCallback } from 'react';
import { FlatList, View, Text, StyleSheet } from 'react-native';
import MessageItem from './MessageItem';
import SharedPostMessage from './SharedPostMessage';
import type { Message } from '../../hooks/useChatMessages';

interface MessageListProps {
  messages: Message[];
  ownerId: string | null;
  onSharedPostPress: (id: string) => void;
  listRef: React.RefObject<FlatList<Message>>;
}

const MessageList: React.FC<MessageListProps> = ({ messages, ownerId, onSharedPostPress, listRef }) => {
  const renderItem = useCallback(({ item }: { item: Message }) => {
    const isOwnMessage = item.sender._id === ownerId;
    return (
      <MessageItem isOwn={!!isOwnMessage} timestamp={item.timestamp}>
        {item.messageType === 'shared_post' && item.sharedPost ? (
          <SharedPostMessage sharedPost={item.sharedPost} onPress={onSharedPostPress} />
        ) : (
          <Text style={[styles.messageText, isOwnMessage ? styles.ownMessageText : styles.otherMessageText]}>
            {item.content}
          </Text>
        )}
      </MessageItem>
    );
  }, [ownerId, onSharedPostPress]);

  return (
    <FlatList
      ref={listRef}
      data={messages}
      keyExtractor={(item) => item._id}
      renderItem={renderItem}
      style={styles.list}
      onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
      ListEmptyComponent={
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>Start your conversation</Text>
        </View>
      }
    />
  );
};

const styles = StyleSheet.create({
  list: { flex: 1, paddingHorizontal: 16, paddingVertical: 8 },
  messageText: { fontSize: 16, marginBottom: 4 },
  ownMessageText: { color: '#fff' },
  otherMessageText: { color: '#000' },
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingTop: 60 },
  emptyText: { fontSize: 16, color: '#666' },
});

export default React.memo(MessageList);
