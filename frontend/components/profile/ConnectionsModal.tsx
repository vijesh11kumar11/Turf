import React from 'react';
import { Modal, View, Text, TouchableOpacity, FlatList, Image } from 'react-native';
import resolveMediaUrl from '../../utils/media';

type ConnectionType = 'myConnections' | 'connectors' | 'turfmates';

export interface ConnectionsModalProps {
  visible: boolean;
  onClose: () => void;
  styles: any;
  type: ConnectionType;
  myConnections: any[];
  connectors: any[];
  turfmates: any[];
  onSelectUser: (user: { userId: string; username: string }) => void;
}

const ConnectionsModal: React.FC<ConnectionsModalProps> = ({
  visible,
  onClose,
  styles,
  type,
  myConnections,
  connectors,
  turfmates,
  onSelectUser,
}) => {
  const title = type === 'myConnections' ? 'My Connections' : type === 'connectors' ? 'Connectors' : 'Turfmates';
  const data = type === 'myConnections' ? myConnections : type === 'connectors' ? connectors : turfmates;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.connectionsModalContainer}>
        <View style={styles.connectionsModalHeader}>
          <TouchableOpacity onPress={onClose}>
            <Text style={styles.modalCloseButton}>✕</Text>
          </TouchableOpacity>
          <Text style={styles.connectionsModalTitle}>{title}</Text>
          <View style={{ width: 30 }} />
        </View>
        <FlatList
          data={data}
          keyExtractor={(item) => item.userId}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.connectionItem}
              onPress={() => onSelectUser({ userId: item.userId, username: item.username })}
            >
              <Image
                source={{ uri: resolveMediaUrl(item.profilePhoto) || 'https://via.placeholder.com/50' }}
                style={styles.connectionAvatar}
              />
              <View style={styles.connectionInfo}>
                <Text style={styles.connectionUsername}>{item.username}</Text>
                <Text style={styles.connectionUserId}>@{item.userId}</Text>
              </View>
            </TouchableOpacity>
          )}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.connectionsModalContent}
        />
      </View>
    </Modal>
  );
};

export default React.memo(ConnectionsModal);
