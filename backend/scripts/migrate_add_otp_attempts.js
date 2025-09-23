// Migration: ensure all existing OTP docs have attempts/locked fields.
// Usage: node scripts/migrate_add_otp_attempts.js
require('dotenv').config();
const mongoose = require('mongoose');
const OTP = require('../models/Otp');

(async () => {
  try {
    if(!process.env.MONGO_URL){
      console.error('MONGO_URL not set');
      process.exit(1);
    }
    await mongoose.connect(process.env.MONGO_URL);
    const result = await OTP.updateMany(
      { $or: [ { attempts: { $exists: false } }, { locked: { $exists: false } } ] },
      { $set: { attempts: 0, locked: false } }
    );
    console.log('Migration complete:', result.modifiedCount, 'documents updated');
  } catch (e) {
    console.error('Migration failed', e);
  } finally {
    await mongoose.disconnect();
  }
})();
