const request = require('supertest');
let app;
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const Owner = require('../models/Owner');

beforeAll(async () => {
  process.env.JWT_SECRET = 'testsecret';
  const srv = require('../server');
  app = srv;
  await new Promise(r => setTimeout(r, 200));
});

describe('Follow route auth', () => {
  test('follow requires auth token', async () => {
    const o1 = await Owner.create({ ownerId: 'o1', phone: '100', username: 'o1', email: 'o1@t.com', password: 'p', verified: true });
    const o2 = await Owner.create({ ownerId: 'o2', phone: '101', username: 'o2', email: 'o2@t.com', password: 'p', verified: true });

    // No token
    const resNo = await request(app).post(`/api/follow/${o2.ownerId}/follow`).send({});
    expect(resNo.status).toBe(401);

    const token = jwt.sign({ ownerId: o1.ownerId, role: 'owner' }, process.env.JWT_SECRET);

    const resOk = await request(app)
      .post(`/api/follow/${o2.ownerId}/follow`)
      .set('Authorization', 'Bearer ' + token)
      .send({});
    expect(resOk.status).toBe(200);
    expect(resOk.body.success).toBe(true);
  });
});
