// Remove obsolete narrow unique index { owner, startTime, durationMinutes } now superseded by broader compound index.
require('dotenv').config();
const mongoose = require('mongoose');
(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    const coll = mongoose.connection.collection('slots');
    const indexes = await coll.indexes();
    const narrow = indexes.find(i => JSON.stringify(i.key) === JSON.stringify({ owner:1, startTime:1, durationMinutes:1 }));
    if(narrow){
      console.log('Dropping narrow unique index:', narrow.name);
      await coll.dropIndex(narrow.name);
    } else {
      console.log('Narrow index not present');
    }
    console.log('Remaining indexes:');
    console.log(await coll.indexes());
    await mongoose.disconnect();
  } catch(e){
    console.error('Cleanup error:', e);
    process.exit(1);
  }
})();
