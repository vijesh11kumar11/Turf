const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // recipient
    message: { type: String, required: true },
    read: { type: Boolean, default: false },
    post: { type: mongoose.Schema.Types.ObjectId, ref: 'Userpost' },
    type: { 
      type: String, 
      enum: [
        'generic',
        'like',
        'comment',
        'connection',
        'turfmate',
        'community_invite',
        'community_join',
        'community_leave'
  ,'community_role'
  ,'community_rename'
  ,'community_remove'
      ],
      default: 'generic'
    },
  community: { type: mongoose.Schema.Types.ObjectId, ref: 'Community' }, // optional community ref
  fromUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // actor that triggered notification
  invite: { type: mongoose.Schema.Types.ObjectId, ref: 'CommunityInvite' } // link to invite for actions
  },
  { timestamps: true }
);

module.exports = mongoose.model('Notification', notificationSchema);
// Consider creating an index manually in Mongo shell:
// db.notifications.createIndex({ createdAt: 1 }, { expireAfterSeconds: 60*60*24*180 }) // 180 days
