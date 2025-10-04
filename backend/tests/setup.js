const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongo;

beforeAll(async () => {
  // Disable scheduled cron jobs & any background workers during tests
  process.env.DISABLE_JOBS = '1';
  mongo = await MongoMemoryServer.create();
  const uri = mongo.getUri();
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'testsecret';
  process.env.MONGODB_URI = uri;
});

beforeEach(async () => {
  // Clean all collections between tests
  const { collections } = mongoose.connection;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
});

afterAll(async () => {
  // Order: disconnect mongoose first, then stop in-memory server (defensive; original lines preserved logically)
  try { await mongoose.disconnect(); } catch(e) { /* ignore */ }
  if (mongo) {
    try { await mongo.stop(); } catch(e) { /* ignore */ }
  }
});
