const Owner = require('../models/Owner');


exports.profileSetup = async (req, res) => {
  try {
    console.log('--- Profile Setup Debug ---');
    console.log('Request body:', req.body);
    console.log('Request files:', req.files);
    console.log('User:', req.user);
    console.log('---------------------------');


  const { gstNumber, address, turfName } = req.body; // Only fields allowed now (turfName optional)

    if (!gstNumber || !address) {
      return res.status(400).json({ error: 'gstNumber and address are required' });
    }


    const gstDocFile = req.files?.gstDoc?.[0] || req.files?.gstDoc;
    const landDocFile = req.files?.landDoc?.[0] || req.files?.landDoc;


    if (!gstDocFile || !landDocFile) {
      return res.status(400).json({ error: 'Both GST and Land documents are required' });
    }


    // Get identifier from token (ownerId is preferred, phone as fallback)
    const ownerId = req.user?.ownerId;
    const phone = req.user?.phone || req.body.phone;
    const userId = req.user?.userId;

    console.log('🔍 Looking for owner with:', { ownerId, phone, userId, userInfo: req.user });

    // Find owner by ownerId (preferred) or phone (fallback) or userId (legacy)
    let owner;
    if (ownerId) {
      owner = await Owner.findOne({ ownerId });
      console.log('📍 Found by ownerId:', owner ? 'Yes' : 'No');
    } else if (phone) {
      owner = await Owner.findOne({ phone });
      console.log('📍 Found by phone:', owner ? 'Yes' : 'No');
    } else if (userId) {
      owner = await Owner.findOne({ userId });
      console.log('📍 Found by userId:', owner ? 'Yes' : 'No');
    }

    // If found by phone but no ownerId, generate one
    if (owner && !owner.ownerId) {
      owner.ownerId = `owner-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      console.log('🆔 Generated new ownerId for existing owner:', owner.ownerId);
    }
    
    if (!owner) {
      return res.status(404).json({ 
        error: 'Owner not found. Please ensure you have completed OTP verification as an owner.',
        debug: { ownerId, phone, userId, userInfo: req.user }
      });
    }


    // update details (only new editable fields)
    if(turfName) owner.turfName = turfName; // optional adjustment
    owner.address = address;
    owner.gst = gstNumber;
    owner.gstDocUrl = `/uploads/${gstDocFile.filename}`;
    owner.landDocUrl = `/uploads/${landDocFile.filename}`;
    owner.profileCompleted = true;
    // Do not downgrade verification if already verified via OTP registration
    if(!owner.verified) {
      owner.verificationStatus = 'pending';
    }


    await owner.save();


    res.json({
      success: true,
      message: 'Profile submitted for verification',
      ownerId: owner.ownerId, // ✅ Use the ownerId field, not _id
      gstDocName: gstDocFile.originalname,
      landDocName: landDocFile.originalname,
      owner: {
        ownerId: owner.ownerId,
        turfName: owner.turfName,
        address: owner.address,
        profileCompleted: owner.profileCompleted,
        verificationStatus: owner.verificationStatus,
      },
    });
  } catch (err) {
    console.error('Error saving owner details:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};


// Sanitize the query parameter to prevent ReDoS attacks
const sanitizeQuery = (query) => {
  if (!query || typeof query !== 'string') return '';
  return query.trim().slice(0, 50); // Limit length to 50 characters
};

// Search verified owners — sorted by location match (near user first)
exports.searchVerifiedOwners = async (req, res) => {
  try {
    const query = sanitizeQuery(req.query.query);
    const userLocation = typeof req.query.userLocation === 'string'
      ? req.query.userLocation.trim().toLowerCase()
      : '';

    if (!query) {
      return res.json({ owners: [] });
    }

    const searchRegex = new RegExp(query, 'i');

    const verifiedOwners = await Owner.find({
      verified: true,
      $or: [
        { username: { $regex: searchRegex } },
        { turfName: { $regex: searchRegex } }
      ]
    }).select('_id username turfName phone verified location').limit(20);

    const mapped = verifiedOwners.map(owner => ({
      id: owner._id,
      username: owner.username,
      turfName: owner.turfName,
      phone: owner.phone,
      verified: owner.verified,
      location: owner.location || '',
      nearUser: userLocation
        ? (owner.location || '').toLowerCase() === userLocation
        : false,
    }));

    // Sort: nearUser first, then rest
    mapped.sort((a, b) => (b.nearUser ? 1 : 0) - (a.nearUser ? 1 : 0));

    res.json({ owners: mapped });
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Secure password change for owner
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if(!currentPassword || !newPassword){
      return res.status(400).json({ error: 'currentPassword and newPassword required' });
    }
    // ownerId from token
    const ownerId = req.user?.ownerId;
    if(!ownerId){
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const owner = await Owner.findOne({ ownerId });
    if(!owner){
      return res.status(404).json({ error: 'Owner not found' });
    }
    // Support legacy plaintext password: if stored hash matches bcrypt pattern use comparePassword, else direct compare
    const stored = owner.password || '';
    let valid = false;
    if(/^\$2[aby]\$\d+\$/.test(stored)){
      const bcrypt = require('bcryptjs');
      valid = await bcrypt.compare(currentPassword, stored);
    } else {
      valid = (currentPassword === stored);
    }
    if(!valid){
      return res.status(400).json({ error: 'Current password incorrect' });
    }
    owner.password = newPassword; // will hash via pre-save hook
    await owner.save();
    return res.json({ success: true, message: 'Password updated' });
  } catch(err){
    console.error('changePassword error', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

// Get lightweight owner status (profile completion)
exports.status = async (req, res) => {
  try {
    const ownerId = req.user?.ownerId;
    if(!ownerId) return res.status(401).json({ error: 'Unauthorized' });
    const owner = await Owner.findOne({ ownerId }).select('ownerId profileCompleted turfName verified');
    if(!owner) return res.status(404).json({ error: 'Owner not found' });
    return res.json({ ownerId: owner.ownerId, profileCompleted: owner.profileCompleted, turfName: owner.turfName, verified: owner.verified });
  } catch(err){
    console.error('status error', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
};
