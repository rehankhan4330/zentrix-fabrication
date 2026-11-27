import { test, before, after, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { setupDb, teardownDb, clearDb, makeApp, createAdmin, validEnquiry } from './helpers.js';

before(setupDb);
after(teardownDb);
beforeEach(clearDb);

async function login(app, creds) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send(creds);
  return { agent, res };
}

// 1x1 PNG
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

describe('auth', () => {
  test('login sets an httpOnly cookie and /me works', async () => {
    const app = await makeApp();
    const creds = await createAdmin();
    const { agent, res } = await login(app, creds);
    assert.equal(res.status, 200);
    const cookie = res.headers['set-cookie'][0];
    assert.match(cookie, /zx_admin=/);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
    assert.ok(!JSON.stringify(res.body).includes(creds.password));
    const me = await agent.get('/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.email, creds.email);
  });

  test('wrong password and unknown user both give 401 with the same message', async () => {
    const app = await makeApp();
    const creds = await createAdmin();
    const a = await request(app).post('/api/auth/login').send({ ...creds, password: 'wrong-password' });
    const b = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'whatever' });
    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.equal(a.body.error, b.body.error);
  });

  test('admin endpoints require auth', async () => {
    const app = await makeApp();
    for (const [m, url] of [
      ['get', '/api/admin/enquiries'],
      ['get', '/api/admin/stats'],
      ['put', '/api/admin/settings'],
      ['get', '/api/admin/projects'],
      ['get', '/api/admin/enquiries/export.csv'],
    ]) {
      const res = await request(app)[m](url);
      assert.equal(res.status, 401, `${m} ${url}`);
    }
  });

  test('tampered token is rejected', async () => {
    const app = await makeApp();
    const res = await request(app).get('/api/auth/me').set('Cookie', 'zx_admin=eyJhbGciOiJub25lIn0.eyJzdWIiOiIxIn0.');
    assert.equal(res.status, 401);
  });

  test('logout clears the cookie', async () => {
    const app = await makeApp();
    const creds = await createAdmin();
    const { agent } = await login(app, creds);
    const out = await agent.post('/api/auth/logout');
    assert.equal(out.status, 200);
    const me = await agent.get('/api/auth/me');
    assert.equal(me.status, 401);
  });
});

describe('admin enquiries, settings, projects', () => {
  test('list, filter, update, export and delete enquiries', async () => {
    const app = await makeApp();
    await request(app).post('/api/enquiries').send(validEnquiry);
    await request(app).post('/api/enquiries').send({ ...validEnquiry, name: '=cmd()', jobType: 'glass-work' });
    const { agent } = await login(app, await createAdmin());

    const list = await agent.get('/api/admin/enquiries?limit=10');
    assert.equal(list.status, 200);
    assert.equal(list.body.total, 2);
    assert.ok(!('ipHash' in list.body.items[0]));

    const filtered = await agent.get('/api/admin/enquiries?jobType=glass-work');
    assert.equal(filtered.body.total, 1);

    const search = await agent.get('/api/admin/enquiries?q=ravi');
    assert.equal(search.body.total, 1);

    const id = search.body.items[0]._id;
    const upd = await agent.patch(`/api/admin/enquiries/${id}`).send({ status: 'contacted', notes: 'Called' });
    assert.equal(upd.status, 200);
    assert.equal(upd.body.status, 'contacted');

    const bad = await agent.patch(`/api/admin/enquiries/${id}`).send({ status: 'nope' });
    assert.equal(bad.status, 400);

    const stats = await agent.get('/api/admin/stats');
    assert.equal(stats.body.contacted, 1);
    assert.equal(stats.body.new, 1);

    const csv = await agent.get('/api/admin/enquiries/export.csv');
    assert.equal(csv.status, 200);
    assert.match(csv.headers['content-type'], /text\/csv/);
    assert.ok(csv.text.includes(`"'=cmd()"`), 'formula injection neutralised');

    const del = await agent.delete(`/api/admin/enquiries/${id}`);
    assert.equal(del.status, 200);
    const after = await agent.get('/api/admin/enquiries');
    assert.equal(after.body.total, 1);
  });

  test('settings update validates and is public afterwards', async () => {
    const app = await makeApp();
    const { agent } = await login(app, await createAdmin());
    const bad = await agent.put('/api/admin/settings').send({ whatsappNumber: '12', instagram: 'not a url' });
    assert.equal(bad.status, 400);
    const ok = await agent.put('/api/admin/settings').send({ whatsappNumber: '+91 98765 43210', area: 'Test area' });
    assert.equal(ok.status, 200);
    const pub = await request(app).get('/api/settings');
    assert.equal(pub.body.whatsappNumber, '919876543210');
    assert.equal(pub.body.area, 'Test area');
  });

  test('project: upload photo, create, publish toggle, reorder and delete', async () => {
    const app = await makeApp();
    const { agent } = await login(app, await createAdmin());
    const upload = async () => {
      const r = await agent.post('/api/admin/uploads').attach('image', PNG, { filename: 'a.png', contentType: 'image/png' });
      assert.equal(r.status, 201, JSON.stringify(r.body));
      return r.body;
    };

    const noImg = await agent.post('/api/admin/projects').send({ title: 'Rack' });
    assert.equal(noImg.status, 400);

    const fake = await agent
      .post('/api/admin/uploads')
      .attach('image', Buffer.from('not really an image file'), { filename: 'x.png', contentType: 'image/png' });
    assert.equal(fake.status, 400);

    const img = await upload();
    assert.match(img.url, /^\/uploads\/[a-f0-9]{32}\.webp$/);
    assert.match(img.thumbUrl, /^\/uploads\/[a-f0-9]{32}-thumb\.webp$/);
    const created = await agent
      .post('/api/admin/projects')
      .send({ title: 'Wall rack', category: 'Shop racks', published: false, images: [img] });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(created.body.images[0].url, img.url);
    assert.equal(created.body.imageUrl, img.url, 'legacy field mirrors the cover');

    assert.equal((await request(app).get(img.url)).status, 200);

    let pub = await request(app).get('/api/projects');
    assert.equal(pub.body.items.length, 0, 'unpublished is hidden');

    const upd = await agent.put(`/api/admin/projects/${created.body._id}`).send({ published: true });
    assert.equal(upd.status, 200);
    pub = await request(app).get('/api/projects');
    assert.equal(pub.body.items.length, 1);
    assert.equal(pub.body.items[0].images[0].thumbUrl, img.thumbUrl);

    const second = await agent.post('/api/admin/projects').send({ title: 'Counter', images: [await upload()] });
    const reorder = await agent.patch('/api/admin/projects/reorder').send({ ids: [second.body._id, created.body._id] });
    assert.equal(reorder.status, 200);
    const all = await agent.get('/api/admin/projects');
    assert.equal(all.body.items[0].title, 'Counter');

    const del = await agent.delete(`/api/admin/projects/${created.body._id}`);
    assert.equal(del.status, 200);
    assert.equal((await request(app).get(img.url)).status, 404);
    assert.equal((await request(app).get(img.thumbUrl)).status, 404);
  });
});
