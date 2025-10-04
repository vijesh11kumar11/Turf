const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
// server.js now exports app immediately; requiring triggers (first) connect.
const User = require('../models/User');
const Message = require('../models/Message');

// Helper to issue JWT for a given userId
function tokenFor(userId){
  return jwt.sign({ role:'user', userId }, process.env.JWT_SECRET, { expiresIn:'30m' });
}

// Build two connected users in DB
async function createConnectedUsers(){
  const ts = Date.now();
  const a = new User({ username:`alice_${ts}`, userId:`u_${ts}_a`, phone:`1000${ts}`, email:`alice_${ts}@t.com`, password:'passA123!' });
  const b = new User({ username:`bob_${ts}`, userId:`u_${ts}_b`, phone:`2000${ts}`, email:`bob_${ts}@t.com`, password:'passB123!' });
  await a.save();
  await b.save();
  // connect them both ways
  a.connectedUsers = [b._id];
  b.connectedUsers = [a._id];
  await a.save();
  await b.save();
  return { a, b };
}

describe('User messages API', () => {
  let app;

  beforeAll(async () => {
    // server.js exports app instance after DB connects
    app = require('../server');
  });

  afterAll(async () => {
    await Message.deleteMany({});
    // No manual mongoose close; global teardown handles it.
  });

  test('send text and fetch', async () => {
    const { a, b } = await createConnectedUsers();
    const tokenA = tokenFor(a.userId);

    const sendRes = await request(app)
      .post('/user/messages/send')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ receiverUserId: b.userId, message: 'hello from test' });

    expect(sendRes.status).toBe(200);
    expect(sendRes.body.success).toBe(true);

    const listRes = await request(app)
      .get(`/user/messages/chat/${b.userId}`)
      .set('Authorization', `Bearer ${tokenA}`);

    expect(listRes.status).toBe(200);
    expect(listRes.body.success).toBe(true);
    const messages = listRes.body.messages;
    expect(Array.isArray(messages)).toBe(true);
    expect(messages.some(m => m.message === 'hello from test')).toBe(true);
  });
});
