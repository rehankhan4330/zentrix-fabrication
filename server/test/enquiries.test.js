import { test, before, after, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { setupDb, teardownDb, clearDb, makeApp, validEnquiry } from './helpers.js';

const { Enquiry } = await import('../src/models/Enquiry.js');
const { normalizeIndianMobile } = await import('../src/validation.js');

before(setupDb);
after(teardownDb);
beforeEach(clearDb);

describe('normalizeIndianMobile', () => {
  test('accepts common formats', () => {
    assert.equal(normalizeIndianMobile('9876543210'), '9876543210');
    assert.equal(normalizeIndianMobile('+91 98765-43210'), '9876543210');
    assert.equal(normalizeIndianMobile('919876543210'), '9876543210');
    assert.equal(normalizeIndianMobile('09876543210'), '9876543210');
  });
  test('rejects invalid numbers', () => {
    assert.equal(normalizeIndianMobile('12345'), null);
    assert.equal(normalizeIndianMobile('5876543210'), null); // must start 6-9
    assert.equal(normalizeIndianMobile('98765432100'), null);
    assert.equal(normalizeIndianMobile('abcdefghij'), null);
  });
});

describe('POST /api/enquiries', () => {
  test('stores a valid enquiry with normalised phone and size', async () => {
    const app = await makeApp();
    const res = await request(app).post('/api/enquiries').send({ ...validEnquiry, utmSource: 'instagram', channel: 'website' });
    assert.equal(res.status, 201);
    assert.ok(res.body.id);
    const doc = await Enquiry.findById(res.body.id).lean();
    assert.equal(doc.phone, '9876543210');
    assert.equal(doc.size, '20 x 12 ft');
    assert.equal(doc.status, 'new');
    assert.equal(doc.channel, 'meta');
    assert.ok(doc.ipHash && doc.ipHash.length === 32);
    assert.ok(!('ip' in doc));
  });

  test('rejects missing name and bad phone with field errors', async () => {
    const app = await makeApp();
    const res = await request(app).post('/api/enquiries').send({ phone: '123' });
    assert.equal(res.status, 400);
    assert.ok(res.body.fields.name);
    assert.ok(res.body.fields.phone);
    assert.equal(await Enquiry.countDocuments(), 0);
  });

  test('rejects too long message and unknown enum values', async () => {
    const app = await makeApp();
    const res = await request(app)
      .post('/api/enquiries')
      .send({ ...validEnquiry, message: 'x'.repeat(1001), jobType: 'rocket' });
    assert.equal(res.status, 400);
    assert.ok(res.body.fields.message);
    assert.ok(res.body.fields.jobType);
  });

  test('honeypot returns success but stores nothing', async () => {
    const app = await makeApp();
    const res = await request(app).post('/api/enquiries').send({ ...validEnquiry, website: 'http://spam' });
    assert.equal(res.status, 201);
    assert.equal(await Enquiry.countDocuments(), 0);
  });

  test('strips mongo operators from input', async () => {
    const app = await makeApp();
    const res = await request(app)
      .post('/api/enquiries')
      .send({ ...validEnquiry, name: { $gt: '' } });
    assert.equal(res.status, 400);
  });

  test('detects IndiaMART channel from ref', async () => {
    const app = await makeApp();
    const res = await request(app).post('/api/enquiries').send({ ...validEnquiry, utmSource: 'indiamart' });
    assert.equal(res.status, 201);
    const doc = await Enquiry.findById(res.body.id).lean();
    assert.equal(doc.channel, 'indiamart');
  });

  test('rate limits after 5 enquiries per window', async () => {
    const app = await makeApp();
    for (let i = 0; i < 5; i++) {
      const r = await request(app).post('/api/enquiries').send(validEnquiry);
      assert.equal(r.status, 201);
    }
    const blocked = await request(app).post('/api/enquiries').send(validEnquiry);
    assert.equal(blocked.status, 429);
  });

  test('rejects bodies over 100kb', async () => {
    const app = await makeApp();
    const res = await request(app)
      .post('/api/enquiries')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ ...validEnquiry, message: 'x'.repeat(120000) }));
    assert.equal(res.status, 413);
    assert.ok(!res.text.includes('at '), 'no stack trace');
  });
});

describe('public endpoints', () => {
  test('GET /api/settings returns empty defaults', async () => {
    const app = await makeApp();
    const res = await request(app).get('/api/settings');
    assert.equal(res.status, 200);
    assert.equal(res.body.phone, '');
    assert.equal(res.body.whatsappNumber, '');
  });

  test('GET /api/projects returns an empty list', async () => {
    const app = await makeApp();
    const res = await request(app).get('/api/projects');
    assert.deepEqual(res.body.items, []);
  });

  test('GET /api/health reports db up', async () => {
    const app = await makeApp();
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.db, 'up');
  });

  test('unknown API route returns JSON 404', async () => {
    const app = await makeApp();
    const res = await request(app).get('/api/nope');
    assert.equal(res.status, 404);
    assert.equal(res.body.error, 'Not found');
  });
});
