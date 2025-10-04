import React from 'react';
import { View, Text, Image, TouchableOpacity } from 'react-native';

export interface WelcomeProfileSummaryProps {
  styles: any;
  isDesktop: boolean;
  username: string;
  bio: string;
  profilePhoto?: string;
  onPressProfile: () => void;
}

const WelcomeProfileSummary: React.FC<WelcomeProfileSummaryProps> = ({ styles, isDesktop, username, bio, profilePhoto, onPressProfile }) => {
  return (
    <View style={[styles.profileSection, isDesktop && styles.desktopProfileSection]}>
      <TouchableOpacity onPress={onPressProfile} style={styles.profileContainer}>
        {profilePhoto ? (
          <Image source={{ uri: profilePhoto }} style={styles.profileImage} />
        ) : (
          <View style={styles.defaultProfile}>
            <Text style={styles.profileInitial}>{username?.[0]?.toUpperCase() || 'U'}</Text>
          </View>
        )}
      </TouchableOpacity>
      <View style={styles.profileInfo}>
        <Text style={[styles.username, isDesktop && styles.desktopUsername]}>{username || 'User'}</Text>
        <Text style={[styles.bio, isDesktop && styles.desktopBio]}>{bio || 'Welcome to your sports journey!'}</Text>
      </View>
    </View>
  );
};

export default React.memo(WelcomeProfileSummary);
