const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  phone: { type: String, required: true, unique: true },
  role: { type: String, default: 'user' },
});

module.exports = mongoose.model('User', UserSchema);
