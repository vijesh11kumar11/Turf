import React from 'react';
import { View, Text, TextInput } from 'react-native';

export interface ProfileBioSectionProps {
  styles: any;
  isDesktop: boolean;
  username: string;
  bio: string;
  isEditing?: boolean;
  setBio?: (v: string) => void;
  maxLength?: number;
  showCounter?: boolean;
}

const ProfileBioSection: React.FC<ProfileBioSectionProps> = ({ styles, isDesktop, username, bio, isEditing, setBio, maxLength = 200, showCounter = true }) => {
  return (
    <View style={[styles.bioSection, isDesktop && styles.desktopBioSection]}>
      <Text style={[styles.displayName, isDesktop && styles.desktopDisplayName]}>{username}</Text>
      {isEditing ? (
        <TextInput
          style={[styles.bioInput, isDesktop && styles.desktopBioInput]}
          value={bio}
          onChangeText={setBio}
          placeholder="Write something about yourself..."
          multiline
          maxLength={maxLength}
        />
      ) : (
        <Text style={[styles.bioText, isDesktop && styles.desktopBioText]}>{bio || 'No bio yet'}</Text>
      )}
      {showCounter && (
        <Text style={styles.bioCounter}>{bio.length}/{maxLength}</Text>
      )}
    </View>
  );
};

export default React.memo(ProfileBioSection);
