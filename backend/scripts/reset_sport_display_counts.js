// Reset sportDisplayCounts to only show football
require('dotenv').config();
const mongoose = require('mongoose');
const Turf = require('../models/Turf');

const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/football-turf-db';

async function reset() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(MONGO_URI);
    console.log('✅ Connected to MongoDB');

    // Find all turfs
    const turfs = await Turf.find({});
    console.log(`\nFound ${turfs.length} turf(s)`);

    for (const turf of turfs) {
      console.log(`\nTurf: ${turf.turfName || 'Unnamed'}`);
      console.log('Current sportDisplayCounts:', turf.sportDisplayCounts ? Object.fromEntries(turf.sportDisplayCounts) : 'none');
      
      // Reset to only football
      turf.sportDisplayCounts = new Map([['football', 1]]);
      await turf.save();
      
      console.log('✅ Reset to:', Object.fromEntries(turf.sportDisplayCounts));
    }

    console.log('\n✅ All sportDisplayCounts reset to { football: 1 }');
    console.log('Refresh your page and only football should appear.');
    console.log('Add sports via "Add Other Sports" to show them in Layout Units.');
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

reset();
