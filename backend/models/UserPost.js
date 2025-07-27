const mongoose = require('mongoose');

const userPostSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  imageUrl: { type: String, required: true },
  caption: { type: String, default: '' },
}, { timestamps: true });

module.exports = mongoose.model('Userpost', userPostSchema);
