const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../server');
const User = require('../models/User');

/**
 * This test validates the updated /auth/login endpoint behavior:
 *  - Successful login with username+password (case-insensitive username)
 *  - 401 Invalid credentials when username not found
 *  - 401 Invalid credentials when password wrong
 */

describe('Auth Login (username)', () => {
  const baseUser = { username: 'LoginUserX', phone: '9998887777', email: 'loginx@test.com', password: 'pass123' };

  // Helper to (re)create user fresh for a test after global beforeEach wipe
  async function createBase(){
    const u = new User({ ...baseUser, userId: 'login-user-x' });
    await u.save();
  }

  test('success with correct username/password', async () => {
    await createBase();
    const res = await request(app)
      .post('/auth/login')
      .send({ username: baseUser.username, password: baseUser.password })
      .expect(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.username).toBe(baseUser.username);
  });

  test('success with different casing username', async () => {
    await createBase();
    const res = await request(app)
      .post('/auth/login')
      .send({ username: baseUser.username.toLowerCase(), password: baseUser.password })
      .expect(200);
    expect(res.body.user.username).toBe(baseUser.username);
  });

  test('invalid credentials for unknown user', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ username: 'NoSuchUser_ABC', password: 'whatever' })
      .expect(401);
    expect(res.body.error).toMatch(/Invalid credentials/i);
  });

  test('invalid credentials for wrong password', async () => {
    await createBase();
    const res = await request(app)
      .post('/auth/login')
      .send({ username: baseUser.username, password: 'wrongpass' })
      .expect(401);
    expect(res.body.error).toMatch(/Invalid credentials/i);
  });
});
