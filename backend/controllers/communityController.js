const Community = require('../models/Community');
const CommunityInvite = require('../models/CommunityInvite');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { randomBytes } = require('crypto');
function generateCommunityId() {
  return randomBytes(4).toString('hex'); // 8-char hex id
}

// Helper to find user by custom userId
async function findUserByCustomId(userId) {
  return User.findOne({ userId });
}

// Ensure user not already in any community
async function ensureNotInCommunity(user) {
  const existing = await Community.findOne({ 'members.user': user._id });
  return !existing;
}

exports.createCommunity = async (req, res) => {
  try {
    const currentUser = await findUserByCustomId(req.userId);
    if (!currentUser) return res.status(404).json({ error: 'User not found' });

    // Check already in community
    const already = await Community.findOne({ 'members.user': currentUser._id });
    if (already) return res.status(400).json({ error: 'Already in a community' });

    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'Name required' });

    const community = await Community.create({
      communityId: generateCommunityId(),
      name,
      head: currentUser._id,
      members: [{ user: currentUser._id, role: 'head' }]
    });

    res.json({ success: true, community });
  } catch (e) {
    console.error('Create community error', e);
    res.status(500).json({ error: 'Internal server error' });
  }
};

exports.myCommunity = async (req, res) => {
  try {
    const currentUser = await findUserByCustomId(req.userId);
    if (!currentUser) return res.status(404).json({ error: 'User not found' });

    const community = await Community.findOne({ 'members.user': currentUser._id })
      .populate('members.user', 'userId username profilePhoto');

    res.json({ success: true, community });
  } catch (e) {
    console.error('My community error', e);
    res.status(500).json({ error: 'Internal server error' });
  }
};

exports.renameCommunity = async (req, res) => {
  try {
    const currentUser = await findUserByCustomId(req.userId);
    const { communityId } = req.params;
    const { name } = req.body;
    const community = await Community.findOne({ communityId }).populate('head members.user');
    if (!community) return res.status(404).json({ error: 'Community not found' });
    if (community.head._id.toString() !== currentUser._id.toString()) {
      return res.status(403).json({ error: 'Only head can rename' });
    }
    if (!name) return res.status(400).json({ error: 'Name required' });
    community.name = name;
    await community.save();
    // Notify other members about rename
    const notifyUsers = community.members.filter(m => m.user._id.toString() !== community.head._id.toString()).map(m => m.user._id);
    await Notification.insertMany(notifyUsers.map(u => ({
      user: u,
      fromUser: currentUser._id,
      community: community._id,
      type: 'community_rename',
      message: `${currentUser.username} renamed the arena to ${name}`
    })));
    res.json({ success: true, community });
  } catch (e) {
    console.error('Rename error', e);
    res.status(500).json({ error: 'Internal server error' });
  }
};

exports.inviteUser = async (req, res) => {
  try {
    const currentUser = await findUserByCustomId(req.userId);
    const { communityId } = req.params;
    const { targetUserId } = req.body; // custom id of invitee

    const community = await Community.findOne({ communityId }).populate('members.user');
    if (!community) return res.status(404).json({ error: 'Community not found' });

    const memberEntry = community.members.find(m => m.user._id.toString() === currentUser._id.toString());
    if (!memberEntry || !['head','subadmin'].includes(memberEntry.role)) {
      return res.status(403).json({ error: 'Not allowed to invite' });
    }

    if (community.members.length >= community.capacity) {
      return res.status(400).json({ error: 'Community at capacity' });
    }

    const targetUser = await findUserByCustomId(targetUserId);
    if (!targetUser) return res.status(404).json({ error: 'Target user not found' });

    // Check target already in community
    const targetCommunity = await Community.findOne({ 'members.user': targetUser._id });
    if (targetCommunity && targetCommunity._id.toString() !== community._id.toString()) {
      // conflict
      // Still allow invitation (user will need to leave their community when accepting)
    }

    // Avoid duplicate pending invites
    const existingInvite = await CommunityInvite.findOne({ community: community._id, to: targetUser._id, status: 'pending' });
    if (existingInvite) {
      return res.json({ success: true, inviteId: existingInvite._id, status: 'pending', alreadyPending: true });
    }

    const invite = await CommunityInvite.create({
      community: community._id,
      from: currentUser._id,
      to: targetUser._id
    });

    await Notification.create({
      user: targetUser._id,
      fromUser: currentUser._id,
      community: community._id,
      invite: invite._id,
      type: 'community_invite',
      message: `${currentUser.username} invited you to join ${community.name}`
    });

  res.json({ success: true, inviteId: invite._id, status: 'pending', alreadyPending: false });
  } catch (e) {
    console.error('Invite error', e);
    res.status(500).json({ error: 'Internal server error' });
  }
};

exports.respondInvite = async (req, res) => {
  try {
    const currentUser = await findUserByCustomId(req.userId);
    const { inviteId } = req.params;
    const { action } = req.body; // 'accept' | 'decline'

    if (!inviteId || !inviteId.match(/^[a-fA-F0-9]{24}$/)) {
      return res.status(400).json({ error: 'Invalid invite id' });
    }
    const invite = await CommunityInvite.findById(inviteId).populate('community');
    if (!invite || invite.status !== 'pending') return res.status(404).json({ error: 'Invite not found or inactive' });
    if (invite.to.toString() !== currentUser._id.toString()) return res.status(403).json({ error: 'Not your invite' });

    if (action === 'decline') {
      invite.status = 'declined';
      invite.respondedAt = new Date();
      await invite.save();
      return res.json({ success: true, status: invite.status });
    }

    if (action === 'accept') {
      // Remove from old community (non-atomic step acceptable; race only affects old community membership list)
      const existingCommunity = await Community.findOne({ 'members.user': currentUser._id });
      if (existingCommunity && existingCommunity._id.toString() !== invite.community._id.toString()) {
        existingCommunity.members = existingCommunity.members.filter(m => m.user.toString() !== currentUser._id.toString());
        await existingCommunity.save();
      }

      // Atomic add with capacity guard: only add if not already member and current size < capacity
      const updated = await Community.findOneAndUpdate(
        {
          _id: invite.community._id,
          // ensure still space: members count strictly less than capacity
          $expr: { $lt: [ { $size: '$members' }, '$capacity' ] },
          'members.user': { $ne: currentUser._id }
        },
        { $push: { members: { user: currentUser._id, role: 'member' } } },
        { new: true }
      ).populate('members.user');

      if (!updated) {
        // Either full or already member (or community gone)
        const existing = await Community.findById(invite.community._id).select('communityId capacity members head');
        if (!existing) return res.status(404).json({ error: 'Community missing' });
        if (existing.members.some(m => m.user.toString() === currentUser._id.toString())) {
          // Already member: treat as idempotent accept
        } else if (existing.members.length >= existing.capacity) {
          return res.status(400).json({ error: 'Community at capacity' });
        } else {
          return res.status(409).json({ error: 'Could not join (race condition)' });
        }
      }

      invite.status = 'accepted';
      invite.respondedAt = new Date();
      await invite.save();

      const communityForNotify = updated || await Community.findById(invite.community._id);
      await Notification.create({
        user: communityForNotify.head,
        fromUser: currentUser._id,
        community: communityForNotify._id,
        type: 'community_join',
        message: `${currentUser.username} joined ${communityForNotify.name}`
      });

      return res.json({ success: true, status: invite.status, communityId: communityForNotify.communityId });
    }

    res.status(400).json({ error: 'Invalid action' });
  } catch (e) {
    console.error('Respond invite error', e);
    res.status(500).json({ error: 'Internal server error' });
  }
};

exports.leaveCommunity = async (req, res) => {
  try {
    const currentUser = await findUserByCustomId(req.userId);
    const community = await Community.findOne({ 'members.user': currentUser._id });
    if (!community) return res.status(404).json({ error: 'Not in a community' });

    const memberEntry = community.members.find(m => m.user.toString() === currentUser._id.toString());
    if (memberEntry.role === 'head') {
      return res.status(400).json({ error: 'Head cannot leave (transfer or delete feature not implemented yet)' });
    }

    community.members = community.members.filter(m => m.user.toString() !== currentUser._id.toString());
    await community.save();

    await Notification.create({
      user: community.head,
      fromUser: currentUser._id,
      community: community._id,
      type: 'community_leave',
      message: `${currentUser.username} left ${community.name}`
    });

    res.json({ success: true });
  } catch (e) {
    console.error('Leave community error', e);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const sanitizeQuery = (query) => {
  if (!query || typeof query !== 'string') return '';
  return query.trim().slice(0, 50); // Limit length to 50 characters
};

exports.searchCommunities = async (req, res) => {
  try {
    const query = sanitizeQuery(req.query.query);
    if (!query) return res.json({ success: true, communities: [] });

    const communities = await Community.find({ name: { $regex: query, $options: 'i' } })
      .select('communityId name capacity members.length');

    res.json({ success: true, communities });
  } catch (e) {
    console.error('Search communities error', e);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Get community info for a specific userId (custom id)
exports.getCommunityByUser = async (req, res) => {
  try {
    const { userId } = req.params; // custom userId
    const user = await findUserByCustomId(userId);
    if (!user) return res.status(404).json({ error: 'User not found' });
    const community = await Community.findOne({ 'members.user': user._id })
      .populate('members.user', 'userId username profilePhoto')
      .select('communityId name members head');
    if (!community) return res.json({ success: true, community: null });
    const memberEntry = community.members.find(m => m.user._id.toString() === user._id.toString());
    res.json({
      success: true,
      community: {
        communityId: community.communityId,
        name: community.name,
        role: memberEntry?.role,
        membersCount: community.members.length,
        head: community.head,
      },
    });
  } catch (e) {
    console.error('Get community by user error', e);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Delete community (head only)
exports.deleteCommunity = async (req, res) => {
  try {
    const currentUser = await findUserByCustomId(req.userId);
    const { communityId } = req.params;
    const community = await Community.findOne({ communityId });
    if (!community) return res.status(404).json({ error: 'Community not found' });
    if (community.head.toString() !== currentUser._id.toString()) {
      return res.status(403).json({ error: 'Only head can delete community' });
    }
    await CommunityInvite.deleteMany({ community: community._id });
    await community.deleteOne();
    res.json({ success: true });
  } catch (e) {
    console.error('Delete community error', e);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Get full community (for management) if requester is head
exports.getManageCommunity = async (req, res) => {
  try {
    const currentUser = await findUserByCustomId(req.userId);
    const community = await Community.findOne({ 'members.user': currentUser._id })
      .populate('members.user', 'userId username profilePhoto');
    if (!community) return res.status(404).json({ error: 'No community' });
    if (community.head.toString() !== currentUser._id.toString()) {
      return res.status(403).json({ error: 'Only head can manage' });
    }
    res.json({ success: true, community });
  } catch (e) {
    console.error('Manage community fetch error', e);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Promote member to subadmin or demote back to member (head only)
exports.setRole = async (req, res) => {
  try {
    const currentUser = await findUserByCustomId(req.userId);
    const { communityId } = req.params;
    const { targetUserId, role } = req.body; // role: 'subadmin' | 'member'
    if (!['subadmin','member'].includes(role)) return res.status(400).json({ error: 'Invalid role' });
    const community = await Community.findOne({ communityId }).populate('members.user');
    if (!community) return res.status(404).json({ error: 'Community not found' });
    if (community.head.toString() !== currentUser._id.toString()) {
      return res.status(403).json({ error: 'Only head can change roles' });
    }
    const targetUser = await findUserByCustomId(targetUserId);
    if (!targetUser) return res.status(404).json({ error: 'Target user not found' });
    const memberEntry = community.members.find(m => m.user._id.toString() === targetUser._id.toString());
    if (!memberEntry) return res.status(404).json({ error: 'User not in community' });
    if (memberEntry.user._id.toString() === community.head.toString()) {
      return res.status(400).json({ error: 'Cannot modify head role' });
    }
    memberEntry.role = role;
    await community.save();

    await Notification.create({
      user: targetUser._id,
      fromUser: currentUser._id,
      community: community._id,
      type: 'community_role',
      message: `Your role in ${community.name} is now ${role}`
    });

    res.json({ success: true });
  } catch (e) {
    console.error('Set role error', e);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Remove a member (head only) from community
exports.removeMember = async (req, res) => {
  try {
    const currentUser = await findUserByCustomId(req.userId);
    const { communityId } = req.params;
    const { targetUserId } = req.body;
    if (!targetUserId) return res.status(400).json({ error: 'targetUserId required' });
    const targetUser = await findUserByCustomId(targetUserId);
    if (!targetUser) return res.status(404).json({ error: 'Target user not found' });

    // Attempt atomic pull with role constraints.
    // Build permission filter variants: head removing (any non-head), or subadmin removing member only.
    const community = await Community.findOne({ communityId }).select('_id head members.user members.role name');
    if (!community) return res.status(404).json({ error: 'Community not found' });
    const requesterEntry = community.members.find(m => m.user.toString() === currentUser._id.toString());
    if (!requesterEntry) return res.status(403).json({ error: 'Not a member' });
    if (targetUser._id.toString() === community.head.toString()) {
      return res.status(400).json({ error: 'Cannot remove head' });
    }
    const targetEntry = community.members.find(m => m.user.toString() === targetUser._id.toString());
    if (!targetEntry) return res.status(404).json({ error: 'User not a member' });

    if (requesterEntry.role === 'subadmin' && targetEntry.role !== 'member') {
      return res.status(403).json({ error: 'Subadmin can remove only members' });
    }
    if (!['head','subadmin'].includes(requesterEntry.role)) {
      return res.status(403).json({ error: 'Not allowed to remove' });
    }

    const roleConstraint = requesterEntry.role === 'subadmin'
      ? { 'members.role': 'member' }
      : {}; // head path

    const updated = await Community.findOneAndUpdate(
      {
        _id: community._id,
        'members.user': targetUser._id,
        ...roleConstraint
      },
      { $pull: { members: { user: targetUser._id } } },
      { new: false }
    );
    if (!updated) {
      return res.status(409).json({ error: 'Removal race or conditions not met' });
    }

    await Notification.create({
      user: targetUser._id,
      fromUser: currentUser._id,
      community: community._id,
      type: 'community_remove',
      message: `You were removed from ${community.name}`
    });
    res.json({ success: true });
  } catch (e) {
    console.error('Remove member error', e);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Get invite status between current user's community and a target user
exports.getInviteStatus = async (req, res) => {
  try {
    const currentUser = await findUserByCustomId(req.userId);
    const { communityId, targetUserId } = req.params;
    const community = await Community.findOne({ communityId }).populate('members.user head');
    if (!community) return res.status(404).json({ error: 'Community not found' });
    // Only allow checking if requester is member
    if (!community.members.some(m => m.user.toString() === currentUser._id.toString())) {
      return res.status(403).json({ error: 'Not a member of this community' });
    }
    const targetUser = await findUserByCustomId(targetUserId);
    if (!targetUser) return res.status(404).json({ error: 'Target user not found' });
    const isMember = community.members.some(m => m.user.toString() === targetUser._id.toString());
    const invite = await CommunityInvite.findOne({ community: community._id, to: targetUser._id, status: 'pending' });
    res.json({ success: true, isMember, pendingInvite: !!invite });
  } catch (e) {
    console.error('Invite status error', e);
    res.status(500).json({ error: 'Internal server error' });
  }
};

exports.getCommunityMembers = async (req, res) => {
  const { limit = 10, skip = 0 } = req.query; // Added pagination defaults
  try {
    const members = await Community.find({})
      .limit(parseInt(limit))
      .skip(parseInt(skip));
    res.status(200).json(members);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch community members' });
  }
};
