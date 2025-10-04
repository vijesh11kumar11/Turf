import React, { useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, ActivityIndicator } from 'react-native';

export interface ArenaManageActionsProps {
  styles: any;
  role: string | undefined;
  deletingCommunity: boolean;
  renaming: boolean;
  leavingCommunity: boolean;
  isHead: boolean;
  isSubadmin: boolean;
  currentName?: string;
  newName: string;
  setNewName: (v: string) => void;
  onDelete: () => void;
  onRename: () => void;
  onToggleInvite: () => void;
  onToggleMembers: () => void;
  onLeave: () => void;
}

const ArenaManageActions: React.FC<ArenaManageActionsProps> = ({
  styles,
  role,
  deletingCommunity,
  renaming,
  leavingCommunity,
  isHead,
  isSubadmin,
  currentName,
  newName,
  setNewName,
  onDelete,
  onRename,
  onToggleInvite,
  onToggleMembers,
  onLeave,
}) => {
  const [renameOpen, setRenameOpen] = useState(false);
  return (
    <>
      <Text style={styles.communityRoleLine}>Your Role: {role}</Text>
      {isHead && (
        <View style={styles.communityActionsRow}>
          <TouchableOpacity style={[styles.commActionBtn, styles.deleteCommBtn, deletingCommunity && {opacity:0.6}]} disabled={deletingCommunity} onPress={onDelete}>
            <Text style={styles.commActionText}>{deletingCommunity? 'Deleting...' : 'Delete'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.commActionBtn,
              styles.manageCommBtn,
              renaming && { opacity: 0.6 }
            ]}
            disabled={renaming}
            onPress={() => {
              // Only open the input; submission is handled by the Add button below
              if (!renameOpen) {
                if (__DEV__) console.log('Opening rename input');
                setRenameOpen(true);
                if (!newName?.trim() && currentName) setNewName(currentName);
              }
            }}
          >
            <Text style={styles.commActionText}>{renaming? 'Renaming...' : 'Rename'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.commActionBtn, styles.manageCommBtn]} onPress={onToggleInvite}>
            <Text style={styles.commActionText}>Invite</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.commActionBtn, styles.manageCommBtn]} onPress={onToggleMembers}>
            <Text style={styles.commActionText}>View Members</Text>
          </TouchableOpacity>
        </View>
      )}
      {isHead && renameOpen && (
        <>
          <View style={{ flexDirection:'row', marginBottom:10 }}>
            <TextInput
              style={styles.inputSmall}
              placeholder='New arena name'
              value={newName}
              onChangeText={setNewName}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={() => {
                if (newName?.trim()) onRename();
              }}
            />
          </View>
          <View style={{ flexDirection:'row', marginBottom:10, gap:10 }}>
            <TouchableOpacity
              style={[
                styles.commActionBtn,
                styles.manageCommBtn,
                (renaming || !newName?.trim()) && { opacity: 0.6 }
              ]}
              disabled={renaming || !newName?.trim()}
              onPress={() => {
                if (__DEV__) console.log('Add pressed with name:', newName);
                onRename();
              }}
            >
              <Text style={styles.commActionText}>{renaming? 'Saving...' : 'Add'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.commActionBtn, styles.leaveCommBtn]}
              disabled={renaming}
              onPress={() => {
                if (__DEV__) console.log('Cancel rename');
                setRenameOpen(false);
                if (currentName) setNewName(currentName);
              }}
            >
              <Text style={styles.commActionText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </>
      )}
      {isSubadmin && (
        <View style={[styles.communityActionsRow,{flexWrap:'wrap'}]}>
          <TouchableOpacity style={[styles.commActionBtn, styles.manageCommBtn]} onPress={onToggleInvite}>
            <Text style={styles.commActionText}>Invite</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.commActionBtn, styles.manageCommBtn]} onPress={onToggleMembers}>
            <Text style={styles.commActionText}>View Members</Text>
          </TouchableOpacity>
        </View>
      )}
      {['subadmin','member'].includes(role || '') && (
        <TouchableOpacity style={[styles.commActionBtn, styles.leaveCommBtn, leavingCommunity && {opacity:0.6}]} disabled={leavingCommunity} onPress={onLeave}>
          <Text style={styles.commActionText}>{leavingCommunity? 'Leaving...' : 'Leave Arena'}</Text>
        </TouchableOpacity>
      )}
    </>
  );
};

export default React.memo(ArenaManageActions);
