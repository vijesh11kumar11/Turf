// const Owner = require('../models/Owner');
// const path = require('path');
// const fs = require('fs');

// exports.profileSetup = async (req, res) => {
//   try {
//     console.log('--- Profile Setup Debug ---');
//     console.log('Request body:', req.body);
//     console.log('Request files:', req.files);
//     console.log('User:', req.user);
//     console.log('---------------------------');

//     const { username, turfName, email, password, address } = req.body;

//     // Validate required fields
//     if (!username || !turfName || !email || !password || !address) {
//       return res.status(400).json({ error: 'All fields are required' });
//     }

//     // Check for files - handle both formats
//     const gstDocFile = req.files?.gstDoc?.[0] || req.files?.gstDoc;
//     const landDocFile = req.files?.landDoc?.[0] || req.files?.landDoc;

//     console.log('GST Doc File:', gstDocFile);
//     console.log('Land Doc File:', landDocFile);

//     if (!gstDocFile || !landDocFile) {
//       return res.status(400).json({ error: 'Both GST and Land documents are required' });
//     }

//     const phone = req.user?.phone || req.body.phone; // fallback for no-auth

//     // Find or create owner
//     let owner = await Owner.findOne({ phone });
//     if (!owner) {
//       return res.status(404).json({ error: 'Owner not found' });
//     }

//     // Update owner details
//     owner.username = username;
//     owner.turfName = turfName;
//     owner.email = email;
//     owner.password = password; // Note: Should be hashed in production
//     owner.address = address;
//     owner.gstDocUrl = `/uploads/${gstDocFile.filename}`;
//     owner.landDocUrl = `/uploads/${landDocFile.filename}`;
//     owner.verificationStatus = 'pending';
//     owner.verified = false;

//     await owner.save();

//     res.json({ 
//       success: true, 
//       message: 'Profile submitted for verification',
//       gstDocName: gstDocFile.originalname,
//       landDocName: landDocFile.originalname,
//       owner: {
//         username: owner.username,
//         turfName: owner.turfName,
//         email: owner.email,
//         address: owner.address,
//         verificationStatus: owner.verificationStatus
//       }
//     });
//   } catch (err) {
//     console.error('Error saving owner details:', err);
//     res.status(500).json({ error: 'Internal server error' });
//   }
// };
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

    const phone = req.user?.phone || req.body.phone;

    let owner = await Owner.findOne({ phone });
    if (!owner) {
      return res.status(404).json({ error: 'Owner not found' });
    }

    // update details
    owner.username = username;
    owner.turfName = turfName;
    owner.email = email;
    owner.password = password; // hash later
    owner.address = address;
    owner.gstDocUrl = `/uploads/${gstDocFile.filename}`;
    owner.landDocUrl = `/uploads/${landDocFile.filename}`;
    owner.verificationStatus = 'pending';
    owner.verified = false;

    await owner.save();

    res.json({
      success: true,
      message: 'Profile submitted for verification',
      ownerId: owner._id, // ✅ This is the missing key
      gstDocName: gstDocFile.originalname,
      landDocName: landDocFile.originalname,
      owner: {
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
