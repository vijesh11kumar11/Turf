import React from 'react';
import { Modal, TouchableOpacity, View, Image, Text } from 'react-native';

export interface ProfileImageModalProps {
  visible: boolean;
  onClose: () => void;
  styles: any;
  profilePhoto?: string;
  username?: string;
}

const ProfileImageModal: React.FC<ProfileImageModalProps> = ({ visible, onClose, styles, profilePhoto, username }) => {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={onClose}>
        <View style={styles.profileImageModalContainer}>
          {profilePhoto ? (
            <Image source={{ uri: profilePhoto }} style={styles.modalProfileImage} />
          ) : (
            <View style={styles.modalDefaultProfileImage}>
              <Text style={styles.modalDefaultProfileText}>{username?.[0]?.toUpperCase() || 'U'}</Text>
            </View>
          )}
          <Text style={styles.modalUsername}>{username}</Text>
        </View>
      </TouchableOpacity>
    </Modal>
  );
};

export default React.memo(ProfileImageModal);
