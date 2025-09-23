const mongoose = require('mongoose');

const OTPSchema = new mongoose.Schema({
  phone: { type: String, required: true, unique: true },
  otp: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  locked: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now, expires: 300 } // OTP expires in 5 mins
});

OTPSchema.statics.registerAttempt = async function(phone) {
  const doc = await this.findOne({ phone });
  if (!doc) return null;
  doc.attempts += 1;
  if (doc.attempts >= 5) doc.locked = true; // lock after 5 failed attempts
  await doc.save();
  return doc;
};

module.exports = mongoose.model('OTP', OTPSchema);