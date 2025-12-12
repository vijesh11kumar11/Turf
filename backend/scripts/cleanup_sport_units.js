// Script to delete all non-football TurfUnits
// Run this to clean up units that were auto-created before the fix

require('dotenv').config();
const mongoose = require('mongoose');
const TurfUnit = require('../models/TurfUnit');

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/football-turf-db';

async function cleanup() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(MONGO_URI);
    console.log('✅ Connected to MongoDB');

    // Find all non-football units (units with sportId set)
    const unitsToDelete = await TurfUnit.find({ 
      sportId: { $exists: true, $ne: null } 
    });

    console.log(`\nFound ${unitsToDelete.length} sport-specific units to delete:`);
    unitsToDelete.forEach(u => {
      console.log(`  - ${u.name} (${u.code})`);
    });

    if (unitsToDelete.length === 0) {
      console.log('\n✅ No units to delete. Database is clean.');
      process.exit(0);
    }

    // Delete them
    console.log('\nDeleting units...');
    const result = await TurfUnit.deleteMany({ 
      sportId: { $exists: true, $ne: null } 
    });

    console.log(`✅ Deleted ${result.deletedCount} units`);
    console.log('\n✅ Cleanup complete! Now only football units remain.');
    console.log('You can now add sports via "Add Other Sports" in Create Slots screen.');
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

cleanup();
