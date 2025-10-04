#!/usr/bin/env node
/**
 * Usage: node scripts/debug_lookup_user.js <identifier>
 * Identifier can be username or phone. Prints matching user doc with key fields.
 */
const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();
const User = require('../models/User');

async function run(){
  const ident = process.argv[2];
  if(!ident){
    console.error('Identifier (username or phone) required');
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGODB_URI);
  const key = ident.toLowerCase();
  const user = /^\d+$/.test(ident)
    ? await User.findOne({ phone: ident })
    : await User.findOne({ $or: [ { usernameLower: key }, { username: { $regex: `^${ident}$`, $options: 'i' } } ] });
  if(!user){
    console.log('No user found for identifier:', ident);
  } else {
    console.log('User found:', {
      _id: user._id,
      userId: user.userId,
      username: user.username,
      usernameLower: user.usernameLower,
      phone: user.phone,
      email: user.email,
      passwordHashPrefix: user.password?.slice(0,10),
      createdAt: user.createdAt,
    });
  }
  await mongoose.disconnect();
}
run().catch(e=>{ console.error(e); process.exit(1); });
