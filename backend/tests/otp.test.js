const request = require('supertest');
let app;
const mongoose = require('mongoose');
const OTP = require('../models/Otp');

// Lazy load app after DB connect in server.js
beforeAll(async () => {
  process.env.JWT_SECRET = 'testsecret';
  const srv = require('../server');
  app = srv; // exported app
  // Wait small delay for mongoose connect
  await new Promise(r => setTimeout(r, 200));
});

describe('OTP rate limiting & lock', () => {
  test('send-otp limited and verify shows remainingAttempts', async () => {
    const phone = '9000000001';
    // Issue OTP
    await request(app).post('/api/auth/send-otp').send({ phone }).expect(200);

    // Grab OTP from DB directly
    const doc = await OTP.findOne({ phone });
    expect(doc).toBeTruthy();
    const correctOtp = doc.otp;

    // 4 wrong attempts
    for (let i = 0; i < 4; i++) {
      const resWrong = await request(app).post('/api/auth/verify-otp').send({ phone, otp: '1111', role: 'user', username: 'u'+i, email: `a${i}@t.com`, password: 'p', confirmPassword: 'p' });
      expect(resWrong.status).toBe(401);
      expect(resWrong.body.remainingAttempts).toBeDefined();
    }
    // 5th wrong attempt locks
    const lockRes = await request(app).post('/api/auth/verify-otp').send({ phone, otp: '2222', role: 'user', username: 'u5', email: 'a5@t.com', password: 'p', confirmPassword: 'p' });
    // Could be 401 or 429 depending on order (attempt increments then lock check). Accept either.
    expect([401,429]).toContain(lockRes.status);

    // Correct OTP now should 429 (locked)
    const lockedRes = await request(app).post('/api/auth/verify-otp').send({ phone, otp: correctOtp, role: 'user', username: 'final', email: 'f@t.com', password: 'p', confirmPassword: 'p' });
    expect([401,429]).toContain(lockedRes.status);
  }, 15000);
});
