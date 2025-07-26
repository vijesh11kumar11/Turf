const OTP = require('../models/Otp');
const User = require('../models/User');
const Owner = require('../models/Owner');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

// Generate and send OTP
exports.sendOtp = async (req, res) => {
  const { phone } = req.body;
  if (!phone) return res.status(400).json({ error: 'Phone number required' });

  // Generate OTP
  const otpCode = Math.floor(1000 + Math.random() * 9000).toString();

  try {
    // Save or update OTP for the phone number
    await OTP.findOneAndUpdate(
      { phone },
      { phone, otp: otpCode, createdAt: new Date() },
      { upsert: true, new: true }
    );
    console.log(`📨 OTP for ${phone}: ${otpCode}`);
    res.json({ message: 'OTP sent successfully' });
  } catch (err) {
    console.error('Error saving OTP:', err);
    res.status(500).json({ error: 'Failed to save OTP' });
  }
};

// Verify OTP and Register User
exports.verifyOtpAndRegister = async (req, res) => {
  const { phone, otp, username, email, password, confirmPassword, role, gst } = req.body;

  // Check if the OTP is valid
  const record = await OTP.findOne({ phone });
  if (!record || record.otp !== otp) {
    return res.status(401).json({ error: 'Invalid OTP' });
  }

  // Check if passwords match
  if (password !== confirmPassword) {
    return res.status(400).json({ error: 'Passwords do not match' });
  }

  // Generate unique userId (Infinest ID)
  const userId = `infinest-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

  try {
    // Create new user (password will be hashed automatically by the model)
    const newUser = new User({
      userId,
      phone,
      username,
      email,
      password, // Password will be hashed automatically by the model pre-save hook
    });

    // Save the user to the database
    await newUser.save();

    // Generate JWT token
    const token = jwt.sign({ userId: newUser.userId, role: 'user' }, process.env.JWT_SECRET, { expiresIn: '7d' });

    res.json({ token });
  } catch (err) {
    console.error('Error registering user:', err);
    if (err.code === 11000) {
      // Handle duplicate key error (username already exists)
      res.status(400).json({ error: 'Username already taken' });
    } else {
      res.status(500).json({ error: 'Internal server error' });
    }
  }
};

// Login User (via phone/username and password)
exports.login = async (req, res) => {
  const { phone, username, password } = req.body;

  console.log('Login request received:', req.body);
  console.log('Phone:', phone, 'Username:', username, 'Password:', password);

  try {
    // Check if either phone or username is provided
    let user;
    if (phone) {
      user = await User.findOne({ phone });
      console.log('Searching by phone, found user:', user ? 'Yes' : 'No');
    } else if (username) {
      user = await User.findOne({ username });
      console.log('Searching by username, found user:', user ? 'Yes' : 'No');
    } else {
      return res.status(400).json({ error: 'Please provide phone number or username' });
    }

    if (!user) {
      return res.status(404).json({ error: 'User does not exist' });
    }

    // Compare the entered password with the hashed password in the database
    const isMatch = await bcrypt.compare(password, user.password);
    console.log('Password match:', isMatch);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }

    // Generate JWT token
    const token = jwt.sign({ userId: user.userId, role: 'user' }, process.env.JWT_SECRET, { expiresIn: '7d' });

    res.json({ 
      token, 
      user: { 
        username: user.username, 
        phone: user.phone, 
        role: 'user' // ✅ Include role in response
      } 
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
};

// Username availability check (for registration)
exports.checkUsername = async (req, res) => {
  const { username } = req.params;

  try {
    const user = await User.findOne({ username });
    if (user) {
      return res.status(400).json({ error: 'Username already taken' });
    } else {
      return res.status(200).json({ message: 'Username available' });
    }
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Error checking username' });
  }
};