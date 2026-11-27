import { test, before, after, beforeEach, describe, mock } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import { Writable } from 'node:stream';
import request from 'supertest';
import sharp from 'sharp';
import { v2 as cloudinary } from 'cloudinary';
import { setupDb, teardownDb, clearDb, makeApp, createAdmin } from './helpers.js';
import { Project } from '../src/models/Project.js';

// Fake credentials (helpers.js cleared the real ones). The Cloudinary client is mocked: no network.
const CLOUD = 'zx-test-cloud';
const KEY = '123456789012345';
const SECRET = 'fake-secret-ABCDEFGHIJKL';
process.env.CLOUDINARY_CLOUD_NAME = CLOUD;
process.env.CLOUDINARY_API_KEY = KEY;
process.env.CLOUDINARY_API_SECRET = SECRET;

const store = new Map(); // public_id -> buffer ("in the cloud")
const uploads = []; // { opts, buf }
const destroys = [];
let failWhen = null; // (opts) => Error | null

function fakeUploadStream(opts, cb) {
  const chunks = [];
  return new Writable({
    write(chunk, _enc, next) {
      chunks.push(chunk);
      next();
    },
    final(done) {
      const buf = Buffer.concat(chunks);
      uploads.push({ opts, buf });
      const err = failWhen?.(opts);
      if (err) cb(err);
      else {
        store.set(opts.public_id, buf);
        cb(null, {
          public_id: opts.public_id,
          secure_url: `https://res.cloudinary.com/${CLOUD}/image/upload/v1700000000/${opts.public_id}.webp`,
          format: 'webp',
          bytes: buf.length,
        });
      }
      done();
    },
  });
}

before(async () => {
  await setupDb();
  mock.method(cloudinary.uploader, 'upload_stream', fakeUploadStream);
  mock.method(cloudinary.uploader, 'destroy', async (id) => {
    destroys.push(id);
    return { result: store.delete(id) ? 'ok' : 'not found' };
  });
});
after(teardownDb);
beforeEach(async () => {
  await clearDb();
  store.clear();
  uploads.length = 0;
  destroys.length = 0;
  failWhen = null;
});

async function adminAgent() {
  const app = await makeApp();
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send(await createAdmin());
  return { app, agent };
}
const png = (color = '#ff6a1f') => sharp({ create: { width: 40, height: 30, channels: 3, background: color } }).png().toBuffer();
const upload = async (agent, buf, name = 'a.png', type = 'image/png') => {
  const r = await agent.post('/api/admin/uploads').attach('image', buf ?? (await png()), { filename: name, contentType: type });
  return r;
};
const localFiles = async () => (await fs.readdir(process.env.UPLOAD_DIR).catch(() => [])).length;
const CLOUD_URL = new RegExp(`^https://res\\.cloudinary\\.com/${CLOUD}/image/upload/v\\d+/zentrix/projects/[a-f0-9]{32}\\.webp$`);

describe('Cloudinary settings', () => {
  test('all three values are needed; common mistakes are named (values never echoed)', async () => {
    const { cloudinaryConfig } = await import('../src/config.js');
    const ok = { CLOUDINARY_CLOUD_NAME: 'demo', CLOUDINARY_API_KEY: KEY, CLOUDINARY_API_SECRET: SECRET };
    assert.equal(cloudinaryConfig(ok).enabled, true);
    assert.equal(cloudinaryConfig({}).problem, 'not configured');
    assert.match(cloudinaryConfig({ ...ok, CLOUDINARY_API_SECRET: '' }).problem, /SECRET is missing/);
    assert.match(cloudinaryConfig({ ...ok, CLOUDINARY_API_KEY: 'abc' }).problem, /digits only/);
    const same = cloudinaryConfig({ ...ok, CLOUDINARY_API_SECRET: KEY });
    assert.equal(same.enabled, false);
    assert.match(same.problem, /same as CLOUDINARY_API_KEY/);
    assert.ok(!same.problem.includes(KEY));
  });
});

describe('Cloudinary storage (mocked client)', () => {
  test('upload: processed WebP + 600 px thumbnail go to zentrix/projects, nothing on the local disk', async () => {
    const { agent } = await adminAgent();
    const before = await localFiles();
    const jpg = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: { r: 200, g: 120, b: 40 } } })
      .jpeg({ quality: 95 })
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const res = await upload(agent, jpg, 'IMG_0001.JPG', 'image/jpeg');
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.match(res.body.url, CLOUD_URL);
    assert.match(res.body.publicId, /^zentrix\/projects\/[a-f0-9]{32}$/);
    assert.equal(res.body.thumbPublicId, `${res.body.publicId}-thumb`);
    assert.ok(res.body.thumbUrl.endsWith(`${res.body.thumbPublicId}.webp`));

    assert.equal(uploads.length, 2);
    for (const u of uploads) {
      assert.equal(u.opts.resource_type, 'image');
      assert.equal(u.opts.asset_folder, 'zentrix/projects');
      assert.ok(u.opts.public_id.startsWith('zentrix/projects/'));
    }
    const full = await sharp(uploads[0].buf).metadata();
    assert.equal(full.format, 'webp');
    assert.equal(`${full.width}x${full.height}`, '1333x2000', 'auto-rotated, max 2000 px');
    assert.equal(full.exif, undefined, 'metadata stripped');
    const thumb = await sharp(uploads[1].buf).metadata();
    assert.equal(`${thumb.format} ${thumb.width}x${thumb.height}`, 'webp 600x900');
    assert.equal(await localFiles(), before, 'no local files written');
  });

  test('projects store url, thumbUrl and publicIds; remove-on-save, delete and bulk delete destroy photo + thumbnail', async () => {
    const { app, agent } = await adminAgent();
    const [a, b, c] = [(await upload(agent)).body, (await upload(agent)).body, (await upload(agent)).body];
    // The client sends only url/thumbUrl/alt/size; publicIds are derived by the server.
    const strip = ({ url, thumbUrl, width, height }) => ({ url, thumbUrl, width, height });
    const p1 = await agent.post('/api/admin/projects').send({ title: 'Cloud rack', images: [strip(a), strip(b)] });
    assert.equal(p1.status, 201, JSON.stringify(p1.body));
    const doc = await Project.findById(p1.body._id).lean();
    assert.equal(doc.images[0].publicId, a.publicId);
    assert.equal(doc.images[0].thumbPublicId, a.thumbPublicId);
    assert.equal(doc.imageUrl, a.url);

    const pub = await request(app).get('/api/projects');
    assert.equal(pub.body.items[0].images[0].url, a.url);
    assert.equal(pub.body.items[0].images[0].publicId, undefined, 'storage ids are not public');

    const upd = await agent.put(`/api/admin/projects/${p1.body._id}`).send({ images: [strip(b)] });
    assert.equal(upd.status, 200);
    assert.deepEqual(destroys.sort(), [a.publicId, a.thumbPublicId].sort());

    destroys.length = 0;
    const p2 = await agent.post('/api/admin/projects').send({ title: 'Cloud counter', images: [strip(c)] });
    const bulk = await agent.post('/api/admin/projects/bulk').send({ action: 'delete', ids: [p2.body._id] });
    assert.equal(bulk.body.deleted, 1);
    assert.deepEqual(destroys.sort(), [c.publicId, c.thumbPublicId].sort());

    destroys.length = 0;
    const del = await agent.delete(`/api/admin/projects/${p1.body._id}`);
    assert.equal(del.status, 200);
    assert.deepEqual(destroys.sort(), [b.publicId, b.thumbPublicId].sort());
    assert.equal(store.size, 0, 'everything removed from the (fake) cloud');
  });

  test('album photos go to zentrix/gallery and are destroyed when removed', async () => {
    const { agent } = await adminAgent();
    const r = await agent.post('/api/admin/uploads').field('folder', 'gallery').attach('image', await png(), { filename: 'g.png', contentType: 'image/png' });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.match(r.body.publicId, /^zentrix\/gallery\/[a-f0-9]{32}$/);
    assert.ok(uploads.every((u) => u.opts.asset_folder === 'zentrix/gallery'));
    const album = (await agent.post('/api/admin/albums').send({ name: 'Racks' })).body;
    const add = await agent.post(`/api/admin/albums/${album._id}/items`).send({ items: [{ url: r.body.url, thumbUrl: r.body.thumbUrl }] });
    assert.equal(add.status, 201, JSON.stringify(add.body));
    assert.equal(add.body.items[0].publicId, r.body.publicId);
    const del = await agent.delete(`/api/admin/albums/${album._id}`);
    assert.equal(del.status, 200);
    assert.deepEqual(destroys.sort(), [r.body.publicId, r.body.thumbPublicId].sort());
  });

  test('discarding an unsaved upload destroys both files; a photo of a saved project is refused', async () => {
    const { agent } = await adminAgent();
    const d = (await upload(agent)).body;
    const ok = await agent.delete('/api/admin/uploads').send({ url: d.url });
    assert.equal(ok.status, 200);
    assert.deepEqual(destroys.sort(), [d.publicId, d.thumbPublicId].sort());

    destroys.length = 0;
    const e = (await upload(agent)).body;
    await agent.post('/api/admin/projects').send({ title: 'Saved', images: [{ url: e.url, thumbUrl: e.thumbUrl }] });
    const refused = await agent.delete('/api/admin/uploads').send({ url: e.url });
    assert.equal(refused.status, 409);
    const refusedThumb = await agent.delete('/api/admin/uploads').send({ url: e.thumbUrl });
    assert.equal(refusedThumb.status, 409);
    assert.equal(destroys.length, 0);
  });

  test('urls from another cloud or folder are rejected', async () => {
    const { agent } = await adminAgent();
    const id = crypto.randomBytes(16).toString('hex');
    for (const url of [
      `https://res.cloudinary.com/someone-else/image/upload/v1/zentrix/projects/${id}.webp`,
      `https://res.cloudinary.com/${CLOUD}/image/upload/v1/other/${id}.webp`,
      `https://evil.example.com/${CLOUD}/image/upload/v1/zentrix/projects/${id}.webp`,
    ]) {
      const r = await agent.post('/api/admin/projects').send({ title: 'Foreign', images: [{ url }] });
      assert.equal(r.status, 400, url);
    }
    const discard = await agent.delete('/api/admin/uploads').send({ url: `https://res.cloudinary.com/someone-else/image/upload/v1/zentrix/projects/${id}.webp` });
    assert.equal(discard.status, 400);
    assert.equal(destroys.length, 0);
  });

  test('Cloudinary failure: clear 502, no key or secret in the response or logs, no half-uploaded photo left', async () => {
    const { agent } = await adminAgent();
    const logged = [];
    const spy = mock.method(console, 'error', (...args) => logged.push(args.join(' ')));
    try {
      failWhen = () => Object.assign(new Error(`Invalid Signature (api_key ${KEY}, secret ${SECRET})`), { http_code: 401 });
      const r1 = await upload(agent);
      assert.equal(r1.status, 502);
      assert.match(r1.body.error, /Cloudinary/);
      assert.ok(!JSON.stringify(r1.body).includes(SECRET) && !JSON.stringify(r1.body).includes(KEY));

      // Photo uploads, thumbnail fails -> the photo is destroyed again.
      failWhen = (opts) => (opts.public_id.endsWith('-thumb') ? new Error('timeout') : null);
      const r2 = await upload(agent);
      assert.equal(r2.status, 502);
      assert.equal(destroys.length, 1);
      assert.equal(store.size, 0);
    } finally {
      spy.mock.restore();
    }
    assert.ok(logged.length >= 2, 'failures are logged');
    assert.ok(logged.every((l) => !l.includes(SECRET) && !l.includes(KEY)), 'no secrets in logs');
  });

  test('old local-disk photos keep working; migrate:cloudinary (dry run, real run, re-run) keeps local files', async () => {
    const { app, agent } = await adminAgent();
    const { migrateToCloudinary } = await import('../src/scripts/migrateToCloudinary.js');
    const dir = process.env.UPLOAD_DIR;
    await fs.mkdir(dir, { recursive: true });
    const idA = crypto.randomBytes(16).toString('hex');
    const idB = crypto.randomBytes(16).toString('hex');
    const webp = await sharp({ create: { width: 900, height: 600, channels: 3, background: '#3a6ea5' } }).webp().toBuffer();
    await fs.writeFile(path.join(dir, `${idA}.webp`), webp);
    await fs.writeFile(path.join(dir, `${idA}-thumb.webp`), webp);
    await fs.writeFile(path.join(dir, `${idB}.webp`), webp);
    const now = new Date();
    const { insertedId: multi } = await Project.collection.insertOne({
      title: 'Local multi', category: '', description: '', published: true, order: 0, createdAt: now, updatedAt: now,
      images: [{ url: `/uploads/${idA}.webp`, thumbUrl: `/uploads/${idA}-thumb.webp`, alt: 'Front' }],
      imageUrl: `/uploads/${idA}.webp`,
    });
    const { insertedId: legacy } = await Project.collection.insertOne({
      title: 'Local legacy', category: '', description: '', published: true, order: 1, createdAt: now, updatedAt: now,
      imageUrl: `/uploads/${idB}.webp`,
    });

    // Local photos are still served from disk and can sit next to Cloudinary photos.
    assert.equal((await request(app).get(`/uploads/${idA}.webp`)).status, 200);
    const cloudPhoto = (await upload(agent)).body;
    const mixed = await agent
      .put(`/api/admin/projects/${multi}`)
      .send({ images: [{ url: `/uploads/${idA}.webp`, thumbUrl: `/uploads/${idA}-thumb.webp`, alt: 'Front' }, { url: cloudPhoto.url, thumbUrl: cloudPhoto.thumbUrl }] });
    assert.equal(mixed.status, 200, JSON.stringify(mixed.body));
    uploads.length = 0;

    const dry = await migrateToCloudinary({ dryRun: true, log: () => {} });
    assert.equal(dry.wouldUpload, 2);
    assert.equal(uploads.length, 0, 'dry run uploads nothing');
    assert.equal((await Project.findById(multi).lean()).images[0].url, `/uploads/${idA}.webp`, 'dry run changes nothing');

    const run = await migrateToCloudinary({ log: () => {} });
    assert.equal(run.uploaded, 2);
    assert.equal(run.failed, 0);
    const m = await Project.findById(multi).lean();
    assert.match(m.images[0].url, CLOUD_URL);
    assert.equal(m.images[0].publicId, `zentrix/projects/${idA}`);
    assert.equal(m.images[0].thumbPublicId, `zentrix/projects/${idA}-thumb`);
    assert.equal(m.images[0].alt, 'Front');
    assert.equal(m.images[1].url, cloudPhoto.url, 'cloud photo untouched');
    assert.equal(m.imageUrl, m.images[0].url);
    const l = await Project.findById(legacy).lean();
    assert.equal(l.images[0].publicId, `zentrix/projects/${idB}`);
    assert.ok(store.has(`zentrix/projects/${idB}-thumb`), 'thumbnail generated for the legacy photo');
    await fs.access(path.join(dir, `${idA}.webp`)); // local files are kept
    await fs.access(path.join(dir, `${idB}.webp`));

    uploads.length = 0;
    const again = await migrateToCloudinary({ log: () => {} });
    assert.equal(again.uploaded, 0);
    assert.equal(uploads.length, 0, 're-run is a no-op');
    assert.ok(again.alreadyInCloud >= 3);
  });
});
