import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';

export interface WelcomeHeaderProps {
  styles: any;
  title: string;
  subtitle: string;
  unreadCount: number;
  messageUnreadCount: number;
  hasCommunity: boolean;
  communityIcon: string; // computed icon (⏳, 👑, 🛡️, 👥, 🏟️)
  onPressSearch: () => void;
  onPressCommunity: () => void;
  onPressMessages: () => void;
  onPressNotifications: () => void;
}

const WelcomeHeader: React.FC<WelcomeHeaderProps> = ({
  styles,
  title,
  subtitle,
  unreadCount,
  messageUnreadCount,
  hasCommunity,
  communityIcon,
  onPressSearch,
  onPressCommunity,
  onPressMessages,
  onPressNotifications,
}) => {
  return (
    <View style={styles.header}>
      <View style={styles.headerContent}>
        <View>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
        <View style={styles.headerButtons}>
          <TouchableOpacity style={styles.notificationButton} onPress={onPressSearch}>
            <Text style={styles.notificationIcon}>🔍</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.notificationButton, hasCommunity ? styles.communityBadge : null]}
            onPress={onPressCommunity}
            disabled={!hasCommunity}
          >
            <Text style={styles.notificationIcon}>{communityIcon}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.notificationButton} onPress={onPressMessages}>
            <Text style={styles.notificationIcon}>💬</Text>
            {messageUnreadCount > 0 && (
              <View style={styles.redDot}>
                <Text style={styles.redDotText}>{messageUnreadCount > 9 ? '9+' : messageUnreadCount}</Text>
              </View>
            )}
          </TouchableOpacity>
          <TouchableOpacity style={styles.notificationButton} onPress={onPressNotifications}>
            <Text style={styles.notificationIcon}>🔔</Text>
            {unreadCount > 0 && (
              <View style={styles.redDot}>
                <Text style={styles.redDotText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

export default React.memo(WelcomeHeader);
