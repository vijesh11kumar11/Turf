require('dotenv').config();
const mongoose = require('mongoose');
const Slot = require('../models/Slot');
const Owner = require('../models/Owner');
const Turf = require('../models/Turf');

(async () => {
  try {
    if(!process.env.MONGODB_URI) throw new Error('MONGODB_URI missing');
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected');

    // Setup: create one owner and two turfs if not exist
    const owner = await Owner.findOne() || await Owner.create({ name: 'IndexTestOwner', email: 'index_test_owner@example.com', password: 'TempPass123!' });
    const turfA = await Turf.findOne({ name: 'IndexTestTurfA', owner: owner._id }) || await Turf.create({ name: 'IndexTestTurfA', owner: owner._id });
    const turfB = await Turf.findOne({ name: 'IndexTestTurfB', owner: owner._id }) || await Turf.create({ name: 'IndexTestTurfB', owner: owner._id });

    const start = new Date();
    start.setMinutes(0,0,0);
    const end = new Date(start.getTime() + 60*60000);

    // Clean any prior test slots
    await Slot.deleteMany({ startTime: start, durationMinutes:60, price: 9999 });

    // Insert slot in turfA with unit = null
    const s1 = await Slot.create({ owner: owner._id, turf: turfA._id, unit: null, date: start, startTime: start, endTime: end, durationMinutes: 60, price: 9999 });
    console.log('Inserted slot A id:', s1._id.toString());

    // Insert slot in turfB with identical time/duration and null unit
    const s2 = await Slot.create({ owner: owner._id, turf: turfB._id, unit: null, date: start, startTime: start, endTime: end, durationMinutes: 60, price: 9999 });
    console.log('Inserted slot B id:', s2._id.toString());

    // Attempt duplicate in same turf/time should fail
    let dupError = null;
    try {
      await Slot.create({ owner: owner._id, turf: turfA._id, unit: null, date: start, startTime: start, endTime: end, durationMinutes: 60, price: 9999 });
    } catch(e){ dupError = e; }
    if(dupError){
      console.log('Duplicate in same turf correctly rejected');
    } else {
      throw new Error('Duplicate in same turf unexpectedly succeeded');
    }

    console.log('SUCCESS: Index behaves as expected.');
    await mongoose.disconnect();
  } catch (e) {
    console.error('Test failure:', e);
    process.exit(1);
  }
})();
