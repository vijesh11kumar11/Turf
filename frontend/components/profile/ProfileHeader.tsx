import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';

export interface ProfileHeaderProps {
  styles: any;
  isDesktop: boolean;
  title: string;
  showBack: boolean;
  onBack: () => void;
  rightSpacerWidth?: number;
}

const ProfileHeader: React.FC<ProfileHeaderProps> = ({ styles, isDesktop, title, showBack, onBack, rightSpacerWidth = 60 }) => {
  return (
    <View style={[styles.header, isDesktop && styles.desktopHeader, !isDesktop && styles.mobileHeader]}> 
      {showBack ? (
        <TouchableOpacity onPress={onBack} style={styles.backButton}>
          <Text style={styles.backButtonText}>← Back</Text>
        </TouchableOpacity>
      ) : (
        // keep layout balance when back button hidden
        <View style={{ width: 60 }} />
      )}
      <Text style={[styles.headerTitle, isDesktop && styles.desktopHeaderTitle, !isDesktop && styles.mobileHeaderTitle]}>
        {title}
      </Text>
      <View style={{ width: rightSpacerWidth }} />
    </View>
  );
};

export default React.memo(ProfileHeader);
