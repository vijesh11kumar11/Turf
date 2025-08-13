const mongoose = require('mongoose');

const communityMemberSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  role: { type: String, enum: ['head', 'subadmin', 'member'], default: 'member' },
  joinedAt: { type: Date, default: Date.now }
}, { _id: false });

const communitySchema = new mongoose.Schema({
  communityId: { type: String, unique: true, index: true }, // Public identifier
  name: { type: String, required: true },
  head: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  members: [communityMemberSchema],
  capacity: { type: Number, default: 50 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

communitySchema.pre('save', function(next) {
  this.updatedAt = new Date();
  next();
});

module.exports = mongoose.model('Community', communitySchema);
