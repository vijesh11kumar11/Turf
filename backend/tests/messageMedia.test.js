const request = require('supertest');
const path = require('path');
const fs = require('fs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const Message = require('../models/Message');

// Reuse exported app (will connect once)
const app = require('../server');

// Create an in-memory temp file (simple PNG header bytes) for upload
function createTempImage(){
  const filePath = path.join(__dirname, 'temp_test_img.png');
  if(!fs.existsSync(filePath)){
    const pngHeader = Buffer.from([0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A]);
    fs.writeFileSync(filePath, pngHeader);
  }
  return filePath;
}

function tokenFor(userId){
  return jwt.sign({ role:'user', userId }, process.env.JWT_SECRET, { expiresIn:'15m' });
}

async function createChatUsers(){
  const ts = Date.now();
  const a = await User.create({ userId:`u_media_${ts}_a`, phone:`77${ts}`, username:`media_a_${ts}`, email:`media_a_${ts}@t.com`, password:'pwA123!' });
  const b = await User.create({ userId:`u_media_${ts}_b`, phone:`88${ts}`, username:`media_b_${ts}`, email:`media_b_${ts}@t.com`, password:'pwB123!' });
  return { a, b };
}

describe('Media message flow', () => {
  afterAll(async () => {
    await Message.deleteMany({});
  });

  test('send image media and retrieve', async () => {
    // Create users fresh inside test (global beforeEach cleanup happens before this)
    const users = await createChatUsers();
    const tokenA = tokenFor(users.a.userId);
    // Establish connection via endpoint
    await request(app)
      .patch('/user/connect')
      .set('Authorization', 'Bearer ' + tokenA)
      .send({ targetUserId: users.b.userId, action: 'connect' })
      .expect(200);

    const img = createTempImage();
    const sendRes = await request(app)
      .post('/user/messages/send-media')
      .set('Authorization', 'Bearer ' + tokenA)
      .field('receiverUserId', users.b.userId)
      .attach('media', img);

    expect(sendRes.status).toBe(200);
    expect(sendRes.body.success).toBe(true);

    const listRes = await request(app)
      .get(`/user/messages/chat/${users.b.userId}`)
      .set('Authorization', 'Bearer ' + tokenA);
    expect(listRes.status).toBe(200);
    const messages = listRes.body.messages || [];
    const mediaMsg = messages.find(m => m.messageType === 'media');
    expect(mediaMsg).toBeTruthy();
    expect(mediaMsg.mediaUrl).toMatch(/\/uploads\//);
  });
});
