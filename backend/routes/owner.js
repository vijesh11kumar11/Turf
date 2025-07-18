const express = require('express');
const router = express.Router();
const Owner = require('../models/Owner');
const upload = require('../middleware/upload');
const authenticate = require('../middleware/authenticate');

router.post(
  '/profile-setup',
  authenticate,
  upload.fields([
    { name: 'gstDoc', maxCount: 1 },
    { name: 'landDoc', maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const phone = req.user.phone;
      const owner = await Owner.findOne({ phone });

      if (!owner) {
        return res.status(404).json({ error: 'Owner not found' });
      }

      const { username, turfName, email, password, address } = req.body;

      // Validate required fields
      if (!username || !turfName || !email || !password || !address) {
        return res.status(400).json({ error: 'All fields are required' });
      }

      // Validate files
      const gstDocFile = req.files?.gstDoc?.[0];
      const landDocFile = req.files?.landDoc?.[0];

      if (!gstDocFile || !landDocFile) {
        return res.status(400).json({ error: 'Both GST and Land documents are required' });
      }

      // Update fields
      owner.username = username;
      owner.turfName = turfName;
      owner.email = email;
      owner.password = password; // 🔐 Passwords should be hashed (see below)
      owner.address = address;
      owner.gstDocUrl = `/uploads/${gstDocFile.filename}`;
      owner.landDocUrl = `/uploads/${landDocFile.filename}`;
      owner.verified = false;

      await owner.save();

      return res.status(200).json({
        message: 'Profile submitted for verification',
        gstDocName: gstDocFile.originalname,
        landDocName: landDocFile.originalname,
      });
    } catch (err) {
      console.error('Profile Setup Error:', err);
      return res.status(500).json({ error: 'Server error' });
    }
  }
);

module.exports = router;
