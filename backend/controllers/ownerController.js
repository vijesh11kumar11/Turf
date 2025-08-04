const Owner = require('../models/Owner');


exports.profileSetup = async (req, res) => {
  try {
    console.log('--- Profile Setup Debug ---');
    console.log('Request body:', req.body);
    console.log('Request files:', req.files);
    console.log('User:', req.user);
    console.log('---------------------------');


    const { username, turfName, email, password, address } = req.body;


    if (!username || !turfName || !email || !password || !address) {
      return res.status(400).json({ error: 'All fields are required' });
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


    // update details
    owner.username = username;
    owner.turfName = turfName;
    owner.email = email;
    owner.password = password; // Store password directly without hashing
    owner.address = address;
    owner.gstDocUrl = `/uploads/${gstDocFile.filename}`;
    owner.landDocUrl = `/uploads/${landDocFile.filename}`;
    owner.verificationStatus = 'pending';
    owner.verified = false;


    await owner.save();


    res.json({
      success: true,
      message: 'Profile submitted for verification',
      ownerId: owner.ownerId, // ✅ Use the ownerId field, not _id
      gstDocName: gstDocFile.originalname,
      landDocName: landDocFile.originalname,
      owner: {
        ownerId: owner.ownerId,
        username: owner.username,
        turfName: owner.turfName,
        email: owner.email,
        address: owner.address,
        verificationStatus: owner.verificationStatus,
      },
    });
  } catch (err) {
    console.error('Error saving owner details:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};


// Search verified owners
exports.searchVerifiedOwners = async (req, res) => {
  try {
    const { query } = req.query;
   
    if (!query || query.trim().length === 0) {
      return res.json({ owners: [] });
    }


    const searchRegex = new RegExp(query, 'i'); // Case-insensitive search
   
    const verifiedOwners = await Owner.find({
      verified: true,
      $or: [
        { username: { $regex: searchRegex } },
        { turfName: { $regex: searchRegex } }
      ]
    }).select('_id username turfName phone verified').limit(20);


    res.json({
      owners: verifiedOwners.map(owner => ({
        id: owner._id,
        username: owner.username,
        turfName: owner.turfName,
        phone: owner.phone,
        verified: owner.verified
      }))
    });
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
    