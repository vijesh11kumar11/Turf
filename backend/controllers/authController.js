const OTP = require('../models/Otp');
const User = require('../models/User');
const Owner = require('../models/Owner');
const jwt = require('jsonwebtoken');

// Generate and send OTP
exports.sendOtp = async (req, res) => {
  const { phone } = req.body;
  if (!phone) return res.status(400).json({ error: 'Phone number required' });

  const otpCode = Math.floor(1000 + Math.random() * 9000).toString();

  await OTP.findOneAndUpdate(
    { phone },
    { phone, otp: otpCode, createdAt: new Date() },
    { upsert: true, new: true }
  );

  console.log(`📨 OTP for ${phone}: ${otpCode}`);

  res.json({ message: 'OTP sent successfully' });
};

// Verify OTP and register user
exports.verifyOtp = async (req, res) => {
  const { phone, otp, role, gst } = req.body;

  const record = await OTP.findOne({ phone });
  if (!record || record.otp !== otp) {
    return res.status(401).json({ error: 'Invalid OTP' });
  }

  if (role === 'user') {
    await User.findOneAndUpdate(
      { phone },
      { phone, role: 'user' },
      { upsert: true, new: true }
    );
  } else if (role === 'owner') {
    await Owner.findOneAndUpdate(
      { phone },
      { phone, gst, role: 'owner' },
      { upsert: true, new: true }
    );
  }

  const token = jwt.sign({ phone, role }, process.env.JWT_SECRET, { expiresIn: '7d' });
  res.json({ token });
};
