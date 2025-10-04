import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';

export interface InvitePanelProps {
  styles: any;
  visible: boolean;
  loading: boolean;
  candidates: Array<{ userId: string; username: string }>;
  inviting: boolean;
  onClose: () => void;
  onInvite: (userId: string) => void;
}

const InvitePanel: React.FC<InvitePanelProps> = ({ styles, visible, loading, candidates, inviting, onClose, onInvite }) => {
  if (!visible) return null;
  return (
    <View style={styles.inlinePanel}>
      <View style={styles.inlinePanelHeader}>
        <Text style={styles.inlinePanelTitle}>Invite Players</Text>
        <TouchableOpacity onPress={onClose}><Text style={styles.closeButton}>✕</Text></TouchableOpacity>
      </View>
      {loading ? <ActivityIndicator size="small" color="#1976d2" /> : candidates.length===0 ? (
        <Text style={styles.emptyText}>No players available to invite</Text>
      ) : candidates.map(u => (
        <View key={u.userId} style={styles.inviteRow}>
          <Text style={styles.inviteName}>{u.username}</Text>
          <TouchableOpacity style={[styles.roleBtn, inviting && {opacity:0.5}]} disabled={inviting} onPress={() => onInvite(u.userId)}>
            <Text style={styles.roleBtnText}>Invite</Text>
          </TouchableOpacity>
        </View>
      ))}
    </View>
  );
};

export default React.memo(InvitePanel);
