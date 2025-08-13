const mongoose = require('mongoose');

const communityInviteSchema = new mongoose.Schema({
  community: { type: mongoose.Schema.Types.ObjectId, ref: 'Community', required: true },
  from: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // inviter (head or subadmin)
  to: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // invitee
  status: { type: String, enum: ['pending', 'accepted', 'declined', 'expired'], default: 'pending' },
  createdAt: { type: Date, default: Date.now },
  respondedAt: { type: Date }
});

module.exports = mongoose.model('CommunityInvite', communityInviteSchema);
