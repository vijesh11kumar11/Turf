const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../server');
const User = require('../models/User');

// Reuse global setup/teardown from existing Jest config (assumes mongodb-memory-server is used in setup.js)

describe('Username suggestions endpoint', () => {
  const base = 'TestUser';
  test('returns suggestions when username taken (case-insensitive)', async () => {
    // Create the base user just before checking to avoid race with initial connection
    await User.create({
      userId: 'u-base',
      phone: '9000000000',
      username: base,
      email: 'base@example.com',
      password: 'password123'
    });
    const existing = await User.findOne({ username: base });
    expect(existing).toBeTruthy();
    const res = await request(app).get(`/auth/check-username/${base.toLowerCase()}`);
    expect(res.status).toBe(400);
    expect(res.body.available).toBe(false);
    expect(Array.isArray(res.body.suggestions)).toBe(true);
    // Should have at least 1 suggestion and not contain the original base (case-insensitive)
    expect(res.body.suggestions.length).toBeGreaterThan(0);
    const lowerSet = res.body.suggestions.map(s => s.toLowerCase());
    expect(lowerSet).not.toContain(base.toLowerCase());
  });

  test('indicates availability for unused username', async () => {
    const res = await request(app).get('/auth/check-username/completelyUniqueName123');
    expect(res.status).toBe(200);
    expect(res.body.available).toBe(true);
    expect(res.body.username).toBe('completelyUniqueName123');
  });
});
