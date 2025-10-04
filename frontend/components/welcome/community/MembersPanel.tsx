import React from 'react';
import { View, Text, TouchableOpacity, TextInput } from 'react-native';

export interface MemberEntry {
  user: { userId: string; username: string };
  role: 'head' | 'subadmin' | 'member';
}

export interface MembersPanelProps {
  styles: any;
  visible: boolean;
  members: MemberEntry[];
  currentUserId?: string;
  isHead: boolean;
  isSubadmin: boolean;
  roleActionUserId: string | null;
  managingMemberId: string | null;
  setManagingMemberId: (id: string | null) => void;
  memberSearch: string;
  setMemberSearch: (v: string) => void;
  onClose: () => void;
  onChangeRole: (userId: string, role: 'subadmin' | 'member') => void;
  onRemove: (userId: string) => void;
  onPressUser: (userId: string, username: string) => void;
}

const MembersPanel: React.FC<MembersPanelProps> = ({
  styles,
  visible,
  members,
  currentUserId,
  isHead,
  isSubadmin,
  roleActionUserId,
  managingMemberId,
  setManagingMemberId,
  memberSearch,
  setMemberSearch,
  onClose,
  onChangeRole,
  onRemove,
  onPressUser,
}) => {
  if (!visible) return null;
  const filtered = members
    .filter(m => m.user?.userId !== currentUserId)
    .filter(m => !memberSearch.trim() || m.user?.username?.toLowerCase().includes(memberSearch.trim().toLowerCase()));

  return (
    <View style={styles.inlinePanel}>
      <View style={styles.inlinePanelHeader}>
        <Text style={styles.inlinePanelTitle}>Members</Text>
        <TouchableOpacity onPress={onClose}><Text style={styles.closeButton}>✕</Text></TouchableOpacity>
      </View>
      <TextInput
        placeholder='Search members...'
        value={memberSearch}
        onChangeText={setMemberSearch}
        style={[styles.inputSmall,{marginRight:0, marginBottom:6}]}
      />
      {filtered.map(m => (
        <View key={m.user.userId} style={styles.memberRow}>
          <TouchableOpacity style={{flex:1}} onPress={() => onPressUser(m.user.userId, m.user.username)}>
            <Text style={styles.memberName}>{m.user.username}</Text>
          </TouchableOpacity>
          <Text style={styles.memberRole}>{m.role}</Text>
          {(isHead || (isSubadmin && m.role==='member')) && (
            <TouchableOpacity style={[styles.roleBtn, {backgroundColor:'#1976d2'}]} onPress={() => setManagingMemberId(managingMemberId===m.user.userId ? null : m.user.userId)}>
              <Text style={styles.roleBtnText}>{managingMemberId===m.user.userId ? 'Close' : 'Manage'}</Text>
            </TouchableOpacity>
          )}
          {managingMemberId===m.user.userId && (
            <View style={styles.manageInlineActions}>
              {isHead && (
                <TouchableOpacity
                  style={[styles.roleBtn, roleActionUserId===m.user.userId && {opacity:0.5}, {marginTop:6}]}
                  disabled={roleActionUserId===m.user.userId}
                  onPress={() => onChangeRole(m.user.userId, m.role==='subadmin' ? 'member' : 'subadmin')}
                >
                  <Text style={styles.roleBtnText}>{m.role==='subadmin' ? 'Demote to Member' : 'Promote to Subadmin'}</Text>
                </TouchableOpacity>
              )}
              {(isHead || (isSubadmin && m.role==='member')) && (
                <TouchableOpacity style={[styles.roleBtn, { backgroundColor:'#e53935', marginTop:6 }]} onPress={() => onRemove(m.user.userId)}>
                  <Text style={styles.roleBtnText}>Remove</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>
      ))}
      {filtered.length === 0 && (
        <Text style={{ fontSize:12, color:'#666', textAlign:'center', paddingVertical:4 }}>No other members yet.</Text>
      )}
    </View>
  );
};

export default React.memo(MembersPanel);
