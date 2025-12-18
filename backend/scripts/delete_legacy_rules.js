const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

// Load .env from backend directory
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const SlotRule = require('../models/SlotRule');

async function deleteLegacyRules() {
  try {
    const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
    if (!mongoUri) {
      console.error('ERROR: No MongoDB URI found in environment variables');
      process.exit(1);
    }
    
    await mongoose.connect(mongoUri);
    console.log('‚úÖ Connected to MongoDB');
    
    // Find all rules WITHOUT a unit field
    const legacyRules = await SlotRule.find({ unit: { $exists: false } });
    console.log(`Ì≥ä Found ${legacyRules.length} legacy rules without unit IDs`);
    
    if (legacyRules.length > 0) {
      const result = await SlotRule.deleteMany({ unit: { $exists: false } });
      console.log(`Ì∑ëÔ∏è  Deleted ${result.deletedCount} legacy rules`);
      console.log('‚úÖ Cleanup complete! Please reload the frontend and create new rules.');
    } else {
      console.log('‚úÖ No legacy rules to delete - database is clean!');
    }
    
    await mongoose.connection.close();
    process.exit(0);
  } catch (error) {
    console.error('‚ùå Error:', error.message);
    process.exit(1);
  }
}

deleteLegacyRules();
