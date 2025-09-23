// Migration: backfill participantsKey for existing Chat docs & remove duplicate reversed-pair chats
require('dotenv').config();
const mongoose = require('mongoose');
const Chat = require('../models/Chat');

(async () => {
  try {
    if(!process.env.MONGODB_URI){
      console.error('MONGODB_URI not set');
      process.exit(1);
    }
    await mongoose.connect(process.env.MONGODB_URI);
    const chats = await Chat.find({});
    const seen = new Map(); // key -> chat _id
    let updates = 0, deletes = 0;
    for(const c of chats){
      const sorted = (c.participants || []).map(p=>p.toString()).sort();
      const key = sorted.join(':');
      if(!c.participantsKey){
        c.participantsKey = key;
        await c.save();
        updates++;
      }
      if(seen.has(key) && seen.get(key).toString() !== c._id.toString()){
        // Duplicate pair; delete the younger (or arbitrary second) one
        await Chat.deleteOne({ _id: c._id });
        deletes++;
      } else {
        seen.set(key, c._id);
      }
    }
    console.log(`Backfill complete. Updated: ${updates}, Duplicates removed: ${deletes}`);
    await mongoose.disconnect();
  } catch(e){
    console.error('Migration error', e);
    process.exit(1);
  }
})();
