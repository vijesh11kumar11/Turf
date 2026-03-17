const OTP = require('../models/Otp');
const User = require('../models/User');
const Owner = require('../models/Owner');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

// Generate and send OTP
exports.sendOtp = async (req, res) => {
  const { phone } = req.body;
  if (!phone) return res.status(400).json({ error: 'Phone number is required for OTP generation.' });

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
  const { phone, otp, username, email, password, confirmPassword, role, gst } = req.body; // gst ignored at registration phase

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

  // Pre-check for duplicate email/username before attempting save
  try {
    const existingByEmail = await User.findOne({ email });
    if (existingByEmail && role === 'user') {
      return res.status(400).json({ error: 'Email already taken', field: 'email' });
    }
    const lowerUsername = username ? username.toLowerCase() : '';
    const existingByUsername = await User.findOne({ $or: [{ usernameLower: lowerUsername }, { username }] });
    if (existingByUsername && role === 'user') {
      return res.status(400).json({ error: 'Username already taken', field: 'username' });
    }
  } catch (preCheckErr) {
    console.error('Pre-registration check error:', preCheckErr);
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
  // Defer GST capture to profile setup; ignore here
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
  const newOwner = new Owner({ ownerId, phone, username, email, password, role: 'owner', verified: true });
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
      // Identify which field caused the duplicate key error
      const keyPattern = err.keyPattern || {};
      let field = 'Account';
      if (keyPattern.email) field = 'Email';
      else if (keyPattern.username || keyPattern.usernameLower) field = 'Username';
      else if (keyPattern.phone) field = 'Phone';
      else if (keyPattern.userId) field = 'User ID';
      res.status(400).json({ error: `${field} already taken`, field: field.toLowerCase() });
    } else {
      res.status(500).json({ error: 'Internal server error' });
    }
  }
};

// Email availability check (for registration)
exports.checkEmail = async (req, res) => {
  const { email } = req.params;
  if (!email || typeof email !== 'string') {
    return res.status(400).json({ error: 'Email required' });
  }
  try {
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(400).json({ error: 'Email already registered', available: false });
    }
    return res.status(200).json({ available: true, email });
  } catch (err) {
    console.error('checkEmail error', err);
    return res.status(500).json({ error: 'Error checking email' });
  }
};

// Simple in-memory metrics & backoff trackers (process lifetime only)
const loginMetrics = { success: 0, failure: 0 };
const failureTracker = new Map(); // key -> { fails, firstFailAt, lockedUntil }
const BACKOFF_FAIL_THRESHOLD = 8;
const BACKOFF_LOCK_MINUTES = 5;

function normalizePhone(p){
  return p.replace(/\s+/g,'').replace(/^\+/,'');
}

exports.login = async (req, res) => {
  // Accept legacy { phone, username } OR new { identifier }
  let identifier = '';
  if(typeof req.body.identifier === 'string') identifier = req.body.identifier.trim();
  const rawPhone = typeof req.body.phone === 'string' ? req.body.phone.trim() : '';
  const rawUsername = typeof req.body.username === 'string' ? req.body.username.trim() : '';
  if(!identifier) identifier = rawPhone || rawUsername;
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  const idType = /^\d+$/.test(identifier) ? 'phone' : 'username';
  const normalizedPhone = idType==='phone' ? normalizePhone(identifier) : '';

  if(!identifier || !password){
    return res.status(400).json({ error: 'Identifier and password are required' });
  }

  // Progressive backoff check
  const now = Date.now();
  const key = identifier.toLowerCase();
  const track = failureTracker.get(key);
  if(track && track.lockedUntil && now < track.lockedUntil){
    const retrySec = Math.ceil((track.lockedUntil - now)/1000);
    return res.status(429).json({ error: 'Too many failed attempts. Try later.', retryAfter: retrySec });
  }

  try {
    let user = null;
    if(idType==='phone'){
      user = await User.findOne({ phone: normalizedPhone });
      if(!user){
        // fallback: maybe stored raw phone was not normalized previously
        user = await User.findOne({ phone: identifier });
      }
      if(process.env.NODE_ENV !== 'test') console.log('Login phone lookup found:', !!user);
    } else {
      // Prefer usernameLower field when available
      user = await User.findOne({ $or: [ { usernameLower: key }, { username: { $regex: `^${identifier}$`, $options: 'i' } } ] });
      if(process.env.NODE_ENV !== 'test') console.log('Login username lookup found:', !!user);
    }

    let passwordOk = false;
    if(user){
      passwordOk = await bcrypt.compare(password, user.password);
    }
    if(!user || !passwordOk){
      loginMetrics.failure++;
      const existing = failureTracker.get(key) || { fails:0, firstFailAt: now, lockedUntil: 0 };
      existing.fails += 1;
      // Lock if threshold exceeded
      if(existing.fails >= BACKOFF_FAIL_THRESHOLD){
        existing.lockedUntil = now + BACKOFF_LOCK_MINUTES*60*1000;
      }
      failureTracker.set(key, existing);
      const debugReason = !user ? 'user_not_found' : 'password_mismatch';
      if(process.env.NODE_ENV !== 'test') console.log('Login failure', { key, fails: existing.fails, lockedUntil: existing.lockedUntil, debugReason });
      const body = { error: 'Invalid credentials' };
      if(process.env.NODE_ENV === 'development' || process.env.DEBUG_LOGIN === 'true') body.reason = debugReason;
      return res.status(401).json(body);
    }

    // On success reset failure tracker for identifier
    failureTracker.delete(key);
    loginMetrics.success++;

    const expiresIn = '7d';
    const token = jwt.sign({ userId: user.userId, internalId: user._id, role: 'user' }, process.env.JWT_SECRET, { expiresIn });
    const decodedExp = Math.floor(Date.now()/1000) + 7*24*60*60; // mirror for client convenience

    return res.json({
      token,
      expiresAt: decodedExp,
      metrics: process.env.NODE_ENV==='test' ? undefined : loginMetrics,
      user: {
        userId: user.userId,
        username: user.username,
        phone: user.phone,
        role: 'user'
      }
    });
  } catch(err){
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Server error' });
  }
};

// Username availability check (for registration) with suggestion support
const { generateUsernameSuggestions } = require('../utils/usernameSuggestions');
exports.checkUsername = async (req, res) => {
  const { username } = req.params;
  if(!username || typeof username !== 'string') {
    return res.status(400).json({ error: 'Username required' });
  }
  try {
    const lowered = username.toLowerCase();
    // Prefer usernameLower field for case-insensitive lookup; fallback regex if field missing
    let user = await User.findOne({ $or: [ { usernameLower: lowered }, { username: username } ] });
    if (user) {
      const suggestions = await generateUsernameSuggestions(username, 5);
      return res.status(400).json({ error: 'Username already taken', available: false, suggestions });
    } else {
      return res.status(200).json({ available: true, username });
    }
  } catch (err) {
    console.error('checkUsername error', err);
    return res.status(500).json({ error: 'Error checking username' });
  }
};

// Owner email/password login (supports email OR phone)
exports.ownerLogin = async (req, res) => {
  try {
    const { email, password } = req.body;
    const identifier = email; // Keep variable name for backward compatibility
    console.log('🔑 Owner login attempt:', { identifier, password: '****' });

    if (!identifier || !password) {
      console.log('❌ Missing identifier or password');
      return res.status(400).json({ error: 'Email/Phone and password are required' });
    }

    // Determine if identifier is email or phone
    const isPhone = /^\d+$/.test(identifier);
    
    // Find owner by email OR phone
    const owner = await Owner.findOne(isPhone ? { phone: identifier } : { email: identifier });
    console.log('👤 Found owner:', owner ? `${owner.email} (verified: ${owner.verified})` : 'Not found');
    
    if (!owner) {
      console.log('❌ Owner not found');
      return res.status(401).json({ error: 'Invalid credentials' });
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
      return res.status(401).json({ error: 'Invalid credentials' });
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