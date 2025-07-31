const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // User receiving the notification
    message: { type: String, required: true }, // The content of the notification
    read: { type: Boolean, default: false }, // Whether the notification is read
    post: { type: mongoose.Schema.Types.ObjectId, ref: 'Userpost', required: false }, // The post related to the notification (optional for connection notifications)
  },
  { timestamps: true }
);

module.exports = mongoose.model('Notification', notificationSchema);
