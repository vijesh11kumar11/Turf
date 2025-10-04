import React from 'react';
import { View, Text, Image, TouchableOpacity } from 'react-native';

export interface StatItem { label: string; count: number; onPress?: () => void; }

export interface ProfileAvatarStatsProps {
  styles: any;
  isDesktop: boolean;
  profilePhoto?: string;
  defaultLetter: string;
  isEditable?: boolean;
  onPressAvatar: () => void;
  stats: StatItem[];
}

const ProfileAvatarStats: React.FC<ProfileAvatarStatsProps> = ({ styles, isDesktop, profilePhoto, defaultLetter, isEditable, onPressAvatar, stats }) => {
  return (
    <View style={[styles.profileSection, isDesktop && styles.desktopProfileSection]}>
      <TouchableOpacity onPress={onPressAvatar} style={styles.profileImageContainer}>
        {profilePhoto ? (
          <Image source={{ uri: profilePhoto }} style={styles.profileImage} />
        ) : (
          <View style={styles.defaultProfileImage}>
            <Text style={styles.defaultProfileText}>{defaultLetter}</Text>
          </View>
        )}
        {isEditable && (
          <View style={styles.editPhotoOverlay}>
            <Text style={styles.editPhotoText}>📷</Text>
          </View>
        )}
      </TouchableOpacity>
      <View style={styles.profileInfo}>
        <View style={styles.statsContainer}>
          {stats.map((s, idx) => (
            <TouchableOpacity key={idx} style={styles.statItem} onPress={s.onPress} disabled={!s.onPress}>
              <Text style={[styles.statNumber, isDesktop && styles.desktopStatNumber]}>{s.count}</Text>
              <Text style={[styles.statLabel, isDesktop && styles.desktopStatLabel]}>{s.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </View>
  );
};

export default React.memo(ProfileAvatarStats);
