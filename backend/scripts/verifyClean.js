const mongoose = require('mongoose');
require('dotenv').config();

const Slot = require('../models/Slot');
const SlotRule = require('../models/SlotRule');

async function verifyClean() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    
    const slots = await Slot.countDocuments();
    const rules = await SlotRule.countDocuments();
    
    console.log('Database Status:');
    console.log('  Slots:', slots);
    console.log('  Rules:', rules);
    console.log('');
    
    if (slots === 0 && rules === 0) {
      console.log('Database is completely clean!');
    } else {
      console.log('Warning: Some documents still exist');
    }
    
  } catch (error) {
    console.error('Error:', error);
  } finally {
    await mongoose.connection.close();
    process.exit(0);
  }
}

verifyClean();
