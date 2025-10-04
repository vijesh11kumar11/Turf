import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';

export interface UserCommunityBlockProps {
  styles: any;
  communityLoading: boolean;
  viewedUserCommunity: any;
  userData: { userId?: string; username?: string } | null;
  currentUserId: string | null;
  myCommunity: any;
  deletingCommunity: boolean;
  leavingCommunity: boolean;
  loadingManage: boolean;
  manageCommunityData: any;
  roleActionUserId: string | null;
  showSubadminManage: boolean;
  setShowSubadminManage: (b: boolean) => void;
  changeRole: (targetUserId: string, role: 'subadmin' | 'member') => void;
  deleteCommunity: () => void;
  leaveCommunity: () => void;
  onManagePress: () => void;
}

const UserCommunityBlock: React.FC<UserCommunityBlockProps> = ({
  styles,
  communityLoading,
  viewedUserCommunity,
  userData,
  currentUserId,
  myCommunity,
  deletingCommunity,
  leavingCommunity,
  loadingManage,
  manageCommunityData,
  roleActionUserId,
  showSubadminManage,
  setShowSubadminManage,
  changeRole,
  deleteCommunity,
  leaveCommunity,
  onManagePress,
}) => {
  if (communityLoading) {
    return <Text style={styles.communityInfoText}>Loading arena...</Text>;
  }

  const isOwn = userData?.userId === currentUserId;
  const roleOfSelf = myCommunity?.members?.find((m: any) => m.user?.userId === currentUserId)?.role;
  const showCard = viewedUserCommunity || (isOwn && myCommunity);

  if (!showCard) {
    return isOwn ? <Text style={styles.communityInfoText}>You are not in any arena yet.</Text> : null;
  }

  return (
    <View style={styles.communityCard}>
      <Text style={styles.communityName}>{(viewedUserCommunity || myCommunity)?.name}</Text>
      <Text style={styles.communityRole}>Role: {viewedUserCommunity?.role || roleOfSelf || 'member'}</Text>

      {/* Head own profile: manage + delete */}
      {((viewedUserCommunity?.role === 'head') || (!viewedUserCommunity && isOwn && roleOfSelf === 'head')) && isOwn && (
        <>
          <View style={styles.manageRow}>
            <TouchableOpacity style={[styles.manageButton, deletingCommunity && { opacity: 0.6 }]} onPress={deleteCommunity} disabled={deletingCommunity}>
              <Text style={styles.manageButtonText}>{deletingCommunity ? 'Deleting...' : 'Delete Arena'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.secondaryButton]} onPress={onManagePress} disabled={loadingManage}>
              <Text style={styles.secondaryButtonText}>{loadingManage ? 'Loading...' : 'Manage Members'}</Text>
            </TouchableOpacity>
          </View>
          {manageCommunityData && (
            <View style={styles.membersManageList}>
              {manageCommunityData.members.filter((m: any) => m.user.userId !== currentUserId).map((m: any) => (
                <View key={m.user.userId} style={styles.memberManageRow}>
                  <Text style={styles.memberManageName}>{m.user.username}</Text>
                  <Text style={styles.memberManageRole}>{m.role}</Text>
                  <TouchableOpacity
                    style={[styles.promoteButton, roleActionUserId === m.user.userId && { opacity: 0.5 }]}
                    disabled={roleActionUserId === m.user.userId}
                    onPress={() => changeRole(m.user.userId, m.role === 'subadmin' ? 'member' : 'subadmin')}
                  >
                    <Text style={styles.promoteButtonText}>{m.role === 'subadmin' ? 'Demote' : 'Promote'}</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
        </>
      )}

      {/* Subadmin own profile: manage (view only) + leave */}
      {((viewedUserCommunity?.role === 'subadmin') || (!viewedUserCommunity && isOwn && roleOfSelf === 'subadmin')) && isOwn && (
        <>
          <TouchableOpacity
            style={[styles.secondaryButton, { marginTop: 10 }]}
            onPress={() => setShowSubadminManage(!showSubadminManage)}
          >
            <Text style={styles.secondaryButtonText}>{showSubadminManage ? 'Hide Members' : 'Manage (View Members)'}</Text>
          </TouchableOpacity>
          {showSubadminManage && myCommunity?.members && (
            <View style={[styles.membersManageList, { marginTop: 10 }] }>
              {myCommunity.members.filter((m: any) => m.user?.userId !== currentUserId).map((m: any) => (
                <View key={m.user.userId} style={styles.memberManageRow}>
                  <Text style={styles.memberManageName}>{m.user.username}</Text>
                  <Text style={styles.memberManageRole}>{m.role}</Text>
                </View>
              ))}
              {myCommunity.members.length <= 1 && (
                <Text style={{ fontSize:12, color:'#666', textAlign:'center', paddingVertical:4 }}>No other members yet.</Text>
              )}
            </View>
          )}
        </>
      )}

      {/* Leave button for subadmin/member on own profile */}
      {isOwn && (['subadmin','member'].includes(viewedUserCommunity?.role) || (!viewedUserCommunity && roleOfSelf && ['subadmin','member'].includes(roleOfSelf))) && (
        <TouchableOpacity style={[styles.leaveArenaButton, leavingCommunity && { opacity: 0.6 }]} onPress={leaveCommunity} disabled={leavingCommunity}>
          <Text style={styles.leaveArenaButtonText}>{leavingCommunity ? 'Leaving...' : 'Leave Arena'}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

export default React.memo(UserCommunityBlock);
