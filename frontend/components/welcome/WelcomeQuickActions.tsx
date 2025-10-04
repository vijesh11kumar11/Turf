import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';

export interface WelcomeQuickActionsProps {
  styles: any;
  isDesktop: boolean;
  onMyProfile: () => void;
  onSharePost: () => void;
  onBookTurf: () => void;
  onCommunity: () => void;
}

const WelcomeQuickActions: React.FC<WelcomeQuickActionsProps> = ({ styles, isDesktop, onMyProfile, onSharePost, onBookTurf, onCommunity }) => {
  return (
    <View style={[styles.actionsGrid, isDesktop && styles.desktopActionsGrid]}>
      <TouchableOpacity style={[styles.actionCard, styles.primaryAction]} onPress={onMyProfile}>
        <Text style={styles.actionIcon}>👤</Text>
        <Text style={styles.actionTitle}>My Profile</Text>
        <Text style={styles.actionSubtitle}>Edit profile & posts</Text>
      </TouchableOpacity>

      <TouchableOpacity style={[styles.actionCard, styles.secondaryAction]} onPress={onSharePost}>
        <Text style={styles.actionIcon}>📸</Text>
        <Text style={styles.actionTitle}>Share Post</Text>
        <Text style={styles.actionSubtitle}>Upload your moment</Text>
      </TouchableOpacity>

      <TouchableOpacity style={[styles.actionCard, styles.tertiaryAction]} onPress={onBookTurf}>
        <Text style={styles.actionIcon}>🏟️</Text>
        <Text style={styles.actionTitle}>Book Turf</Text>
        <Text style={styles.actionSubtitle}>Find nearby turfs</Text>
      </TouchableOpacity>

      <TouchableOpacity style={[styles.actionCard, styles.quaternaryAction]} onPress={onCommunity}>
        <Text style={styles.actionIcon}>👥</Text>
        <Text style={styles.actionTitle}>Community</Text>
        <Text style={styles.actionSubtitle}>Connect with players</Text>
      </TouchableOpacity>
    </View>
  );
};

export default React.memo(WelcomeQuickActions);
