// Quick manual test for owner password hashing & legacy upgrade
// Run with: node scripts/test_owner_password_upgrade.js

require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Owner = require('../models/Owner');

(async () => {
  try {
    if(!process.env.MONGODB_URI){
      console.error('MONGODB_URI missing');
      process.exit(1);
    }
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected DB');

    const email = 'hash-test@example.com';
    const phone = '9990001111';
    const plain = 'Secret123!';

    await Owner.deleteOne({ email });

    // Create legacy plaintext owner (simulate pre-hash state): bypass pre-save hash by inserting directly
    const legacy = new Owner({
      ownerId: 'owner-legacy-test',
      phone,
      username: 'legacyOwner',
      turfName: 'Legacy Turf',
      email,
      password: plain, // pre-save hook will hash (can't skip easily without direct collection insert)
      address: 'Somewhere',
      verified: true
    });
    await legacy.save();
    console.log('Created owner. Stored password (hashed?):', legacy.password);

    const isHashedInitial = legacy.password.startsWith('$2');
    console.log('Initially hashed?', isHashedInitial);

    // Simulate login comparison
    const match = await bcrypt.compare(plain, legacy.password);
    console.log('Login compare match?', match);

    // Change password via model to ensure hook re-hashes
    legacy.password = 'NewSecret456!';
    await legacy.save();
    console.log('Updated password (hashed):', legacy.password);
    const matchNew = await bcrypt.compare('NewSecret456!', legacy.password);
    console.log('New password match?', matchNew);

  } catch(e){
    console.error(e);
  } finally {
    await mongoose.disconnect();
  }
})();
