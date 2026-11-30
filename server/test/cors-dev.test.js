import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { setupDb, teardownDb, makeApp } from './helpers.js';

before(setupDb);
after(teardownDb);

// Vite moves to 5174, 5175 ... when 5173 is busy; the public settings must still load in development.
test('development: any localhost port may read the public settings', async () => {
  const app = await makeApp();
  const r = await request(app).get('/api/settings').set('Origin', 'http://localhost:5176');
  assert.equal(r.status, 200);
  assert.equal(r.headers['access-control-allow-origin'], 'http://localhost:5176');
});

test('other origins are still not allowed', async () => {
  const app = await makeApp();
  const r = await request(app).get('/api/settings').set('Origin', 'https://evil.example');
  assert.equal(r.headers['access-control-allow-origin'], undefined);
});
