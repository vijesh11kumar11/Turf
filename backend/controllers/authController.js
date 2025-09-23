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
    // Reset attempts and locked flag when issuing new OTP
    await OTP.findOneAndUpdate(
      { phone },
      { phone, otp: otpCode, createdAt: new Date(), attempts: 0, locked: false },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    console.log(`📨 OTP for ${phone}: ${otpCode}`);
    res.json({ message: 'OTP sent successfully' });
  } catch (err) {
    console.error('Error saving OTP:', err);
    res.status(500).json({ error: 'Failed to save OTP' });
  }
};

// Verify OTP and Register User or Owner
exports.verifyOtpAndRegister = async (req, res) => {
  const { phone, otp, username, email, password, confirmPassword, role, gst } = req.body;

  console.log('🔐 OTP Verification Request:', { phone, role, username, email });

  // 1. Validate OTP strictly BEFORE any owner/user verification changes
  const record = await OTP.findOne({ phone });
  if (!record) {
    return res.status(401).json({ error: 'Invalid or expired OTP' });
  }
  // Backfill defaults if old doc
  if (record.attempts === undefined) record.attempts = 0;
  if (record.locked === undefined) record.locked = false;
  // Check locked state
  if (record.locked) {
    return res.status(429).json({ error: 'Too many attempts. Request a new OTP.' });
  }
  // Check TTL manually (defense in depth) - 5 minutes
  const ageMs = Date.now() - new Date(record.createdAt).getTime();
  if (ageMs > 5 * 60 * 1000) {
    await OTP.deleteOne({ phone }).catch(()=>{});
    return res.status(401).json({ error: 'OTP expired. Please request a new one.' });
  }
  if (record.otp !== otp) {
    const updated = await OTP.registerAttempt(phone);
    const attemptsUsed = (updated?.attempts) || 0;
    const remaining = Math.max(0, 5 - attemptsUsed);
    return res.status(401).json({ error: 'Incorrect OTP', remainingAttempts: remaining, locked: updated?.locked || false });
  }

  // Check if passwords match
  if (password !== confirmPassword) {
    return res.status(400).json({ error: 'Passwords do not match' });
  }

  try {
    if (role === 'user') {
      // Generate unique userId (Infinest ID)
      const userId = `infinest-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      
      console.log('👤 Creating USER with userId:', userId);

      // Create new user
      const newUser = new User({
        userId,
        phone,
        username,
        email,
        password, // Password will be hashed automatically by the model pre-save hook
      });

      await newUser.save();

      // Generate JWT token for user
  const token = jwt.sign({ userId: newUser.userId, internalId: newUser._id, role: 'user' }, process.env.JWT_SECRET, { expiresIn: '7d' });
      console.log('✅ USER token generated');
      
      res.json({ token });
      
    } else if (role === 'owner') {
      // Ensure OTP matched; now proceed with creation or controlled upgrade
      const existingOwner = await Owner.findOne({ phone });
      if (existingOwner) {
        // Only mark verified AFTER successful OTP (already validated above)
        console.log('♻️ Completing existing owner registration after OTP success');
        if (username) existingOwner.username = username; // allow filling missing fields
        if (email) existingOwner.email = email;
        if (password) existingOwner.password = password; // TODO: hash later
        if (gst) existingOwner.gst = gst;
        // Assign an ownerId if missing
        if (!existingOwner.ownerId) {
          existingOwner.ownerId = `owner-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        }
        existingOwner.verified = true; // verified only now, due to OTP success
        await existingOwner.save();
        await OTP.deleteOne({ phone }).catch(()=>{});
  const token = jwt.sign({ ownerId: existingOwner.ownerId, internalId: existingOwner._id, phone: existingOwner.phone, role: 'owner' }, process.env.JWT_SECRET, { expiresIn: '7d' });
        console.log('✅ Existing OWNER completed & token generated');
        return res.json({ token, verified: true, upgraded: true });
      }

      // Create new owner record (verified because OTP succeeded right now)
      const ownerId = `owner-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      console.log('🏢 Creating new OWNER after OTP success with ownerId:', ownerId);
      const newOwner = new Owner({ ownerId, phone, username, email, password, gst, role: 'owner', verified: true });
      await newOwner.save();
      await OTP.deleteOne({ phone }).catch(()=>{});
  const token = jwt.sign({ ownerId: newOwner.ownerId, internalId: newOwner._id, phone: newOwner.phone, role: 'owner' }, process.env.JWT_SECRET, { expiresIn: '7d' });
      console.log('✅ New OWNER token generated');
      return res.json({ token, verified: true, upgraded: false });

    } else {
      return res.status(400).json({ error: 'Invalid role specified' });
    }

  } catch (err) {
    console.error('Error during registration:', err);
    if (err.code === 11000) {
      // Handle duplicate key error (username already exists)
      res.status(400).json({ error: 'Username or phone already taken' });
    } else {
      res.status(500).json({ error: 'Internal server error' });
    }
  }
};

// Login User (via phone/username and password)
exports.login = async (req, res) => {
  const { phone, username, password } = req.body;

  console.log('Login request received:', { phone, username, password: '****' });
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
  const token = jwt.sign({ userId: user.userId, internalId: user._id, role: 'user' }, process.env.JWT_SECRET, { expiresIn: '7d' });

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

// Owner email/password login
exports.ownerLogin = async (req, res) => {
  try {
    const { email, password } = req.body;
    console.log('🔑 Owner login attempt:', { email, password: '****' });

    if (!email || !password) {
      console.log('❌ Missing email or password');
      return res.status(400).json({ error: 'Email and password are required' });
    }

    // Find owner by email
    const owner = await Owner.findOne({ email });
    console.log('👤 Found owner:', owner ? `${owner.email} (verified: ${owner.verified})` : 'Not found');
    
    if (!owner) {
      console.log('❌ Owner not found');
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Check if owner is verified
    if (!owner.verified) {
      console.log('❌ Owner not verified');
      return res.status(401).json({ error: 'Account not verified. Please complete registration first.' });
    }

    // Compare password (supports legacy plaintext or hashed)
    let valid = false;
    const stored = owner.password || '';
    if (/^\$2[aby]\$\d+\$/.test(stored)) {
      // hashed
      valid = await bcrypt.compare(password, stored);
    } else {
      // legacy plaintext
      valid = (password === stored);
    }
    if(!valid){
      console.log('❌ Password mismatch');
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    // If legacy plaintext, upgrade to hash silently
    if(!/^\$2[aby]\$\d+\$/.test(stored)){
      owner.password = password; // pre-save hook will hash
      await owner.save();
    }

    console.log('✅ Login successful, generating token');
    // Generate JWT token
    const token = jwt.sign(
      { ownerId: owner.ownerId, internalId: owner._id, phone: owner.phone, role: 'owner' },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      owner: {
        ownerId: owner.ownerId,
        id: owner._id,
        email: owner.email,
        username: owner.username,
        turfName: owner.turfName,
        verified: owner.verified
      }
    });
  } catch (error) {
    console.error('Owner login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};