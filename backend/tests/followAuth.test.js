const request = require('supertest');
let app;
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const Owner = require('../models/Owner');
const User = require('../models/User');

beforeAll(async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'testsecret';
  app = require('../server');
  await new Promise(r => setTimeout(r, 150));
});

describe('Follow route auth', () => {
  test('follow requires auth token and user can follow owner', async () => {
    const ownerTarget = await Owner.create({ ownerId: 'o2', phone: '101', username: 'o2', email: 'o2@t.com', password: 'p', verified: true });
    const userFollower = await User.create({ userId: 'u1', phone: '900', username: 'user1', email: 'user1@t.com', password: 'p', role:'user' });

    // No token
    const resNo = await request(app).post(`/follow/${ownerTarget.ownerId}/follow`).send({});
    expect(resNo.status).toBe(401);

    const token = jwt.sign({ userId: userFollower.userId, role: 'user' }, process.env.JWT_SECRET);

    const resOk = await request(app)
      .post(`/follow/${ownerTarget.ownerId}/follow`)
      .set('Authorization', 'Bearer ' + token)
      .send({});
    // Expect success true (route returns success true on follow action)
    expect([200, 201]).toContain(resOk.status);
    expect(resOk.body.success).toBe(true);
  });
});
