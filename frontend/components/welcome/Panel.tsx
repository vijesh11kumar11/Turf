import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';

export interface PanelProps {
  styles: any;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

const Panel: React.FC<PanelProps> = ({ styles, title, onClose, children }) => {
  return (
    <View style={styles.notificationsPanel}>
      <View style={styles.notificationsHeader}>
        <Text style={styles.notificationsTitle}>{title}</Text>
        <TouchableOpacity onPress={onClose}>
          <Text style={styles.closeButton}>✕</Text>
        </TouchableOpacity>
      </View>
      {children}
    </View>
  );
};

export default React.memo(Panel);
