const Owner = require('../models/Owner');
const path = require('path');
const fs = require('fs');

exports.profileSetup = async (req, res) => {
  try {
    const { username, turfName, email, password, address } = req.body;

    if (!req.files?.gstDoc || !req.files?.landDoc) {
      return res.status(400).json({ error: 'Documents missing' });
    }

    const gstDocPath = req.files.gstDoc[0].path;
    const landDocPath = req.files.landDoc[0].path;

    const phone = req.user?.phone || req.body.phone; // fallback for no-auth

    const updatedOwner = await Owner.findOneAndUpdate(
      { phone },
      {
        username,
        turfName,
        email,
        password,
        address,
        gstDoc: gstDocPath,
        landDoc: landDocPath,
        verificationStatus: 'pending',
      },
      { new: true, upsert: true }
    );

    res.json({ success: true, message: 'Owner details saved', owner: updatedOwner });
  } catch (err) {
    console.error('Error saving owner details:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
};
