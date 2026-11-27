import { test, before, after, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import request from 'supertest';
import sharp from 'sharp';
import { setupDb, teardownDb, clearDb, makeApp, createAdmin } from './helpers.js';
import { Project } from '../src/models/Project.js';
import { migrateProjectImages } from '../src/scripts/migrateProjectImages.js';

before(setupDb);
after(teardownDb);
beforeEach(clearDb);

async function adminAgent() {
  const app = await makeApp();
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send(await createAdmin());
  return { app, agent };
}

const stored = (url) => path.join(process.env.UPLOAD_DIR, path.basename(url));
const exists = (url) => fs.access(stored(url)).then(() => true, () => false);

const postFile = (agent, buf, filename, contentType) =>
  agent.post('/api/admin/uploads').attach('image', buf, { filename, contentType });

const smallPng = (color = '#ff6a1f') =>
  sharp({ create: { width: 40, height: 30, channels: 3, background: color } }).png().toBuffer();

async function uploadMany(agent, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const r = await postFile(agent, await smallPng(`#${(i * 40).toString(16).padStart(2, '0')}6a1f`), `p${i}.png`, 'image/png');
    assert.equal(r.status, 201, JSON.stringify(r.body));
    out.push(r.body);
  }
  return out;
}

describe('image uploads', () => {
  test('large photo is auto-rotated, resized to 2000 px, stored as WebP without metadata, plus a 600 px thumbnail', async () => {
    const { agent } = await adminAgent();
    // 3000 x 2000 landscape pixels with EXIF orientation 6 (phone held upright) -> shown as 2000 x 3000.
    const jpg = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: { r: 200, g: 120, b: 40 } } })
      .jpeg({ quality: 95 })
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const res = await postFile(agent, jpg, 'IMG_0001.JPG', 'image/jpeg');
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.match(res.body.url, /^\/uploads\/[a-f0-9]{32}\.webp$/);
    assert.equal(res.body.width, 1333);
    assert.equal(res.body.height, 2000);

    const full = await fs.readFile(stored(res.body.url));
    const meta = await sharp(full).metadata();
    assert.equal(meta.format, 'webp');
    assert.equal(meta.height, 2000);
    assert.equal(meta.width, 1333);
    assert.equal(meta.exif, undefined, 'metadata stripped');
    assert.equal(meta.orientation, undefined);
    assert.ok(full.length < 1024 * 1024);

    const thumb = await sharp(await fs.readFile(stored(res.body.thumbUrl))).metadata();
    assert.equal(thumb.format, 'webp');
    assert.equal(thumb.width, 600);
    assert.equal(thumb.height, 900);
  });

  test('without Cloudinary settings photos fall back to the local disk', async () => {
    const { app, agent } = await adminAgent();
    const res = await postFile(agent, await smallPng(), 'a.png', 'image/png');
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.match(res.body.url, /^\/uploads\/[a-f0-9]{32}\.webp$/);
    assert.equal(res.body.publicId, undefined);
    assert.equal(await exists(res.body.url), true);
    assert.equal(await exists(res.body.thumbUrl), true);
    assert.equal((await request(app).get(res.body.url)).status, 200);
    const created = await agent.post('/api/admin/projects').send({ title: 'Local photo', images: [res.body] });
    assert.equal(created.status, 201);
    assert.equal(created.body.images[0].publicId, undefined);
  });

  test('file over 25 MB is rejected with a clear message', async () => {
    const { agent } = await adminAgent();
    const big = Buffer.alloc(26 * 1024 * 1024);
    big.set([0xff, 0xd8, 0xff, 0xe0]);
    const res = await postFile(agent, big, 'huge.jpg', 'image/jpeg');
    assert.equal(res.status, 413);
    assert.match(res.body.error, /larger than 25 MB/);
  });

  test('corrupted image is rejected with a clear message', async () => {
    const { agent } = await adminAgent();
    const broken = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(4000, 7)]);
    const res = await postFile(agent, broken, 'broken.jpg', 'image/jpeg');
    assert.equal(res.status, 400);
    assert.match(res.body.error, /could not be read/);
  });

  test('non-image types and extensions are rejected', async () => {
    const { agent } = await adminAgent();
    const gif = await postFile(agent, await smallPng(), 'x.gif', 'image/png');
    assert.equal(gif.status, 400);
    const pdf = await postFile(agent, Buffer.from('%PDF-1.4 hello'), 'x.pdf', 'application/pdf');
    assert.equal(pdf.status, 400);
    assert.match(pdf.body.error, /JPEG, PNG or WebP/);
  });

  test('unsaved upload can be discarded; a saved one cannot', async () => {
    const { agent } = await adminAgent();
    const [a, b] = await uploadMany(agent, 2);
    const del = await agent.delete('/api/admin/uploads').send({ url: a.url });
    assert.equal(del.status, 200);
    assert.equal(await exists(a.url), false);
    assert.equal(await exists(a.thumbUrl), false);

    await agent.post('/api/admin/projects').send({ title: 'Saved', images: [b] });
    const refused = await agent.delete('/api/admin/uploads').send({ url: b.url });
    assert.equal(refused.status, 409);
    assert.equal(await exists(b.url), true);

    const bad = await agent.delete('/api/admin/uploads').send({ url: '/uploads/../../package.json' });
    assert.equal(bad.status, 400);
  });
});

describe('projects with many photos', () => {
  test('ordered photos, cover change, removing a photo deletes its files, max 10', async () => {
    const { app, agent } = await adminAgent();
    const imgs = await uploadMany(agent, 5);
    const created = await agent.post('/api/admin/projects').send({
      title: 'Medical store, Thane',
      images: imgs.map((i, n) => ({ ...i, alt: n === 0 ? 'Front view of the counter' : '' })),
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.deepEqual(created.body.images.map((i) => i.url), imgs.map((i) => i.url));
    assert.equal(created.body.images[0].alt, 'Front view of the counter');

    // New cover = photo 3, photo 2 removed.
    const next = [imgs[3], imgs[0], imgs[2], imgs[4]];
    const upd = await agent.put(`/api/admin/projects/${created.body._id}`).send({ images: next });
    assert.equal(upd.status, 200, JSON.stringify(upd.body));
    assert.equal(upd.body.imageUrl, imgs[3].url, 'cover mirrored to imageUrl');
    assert.equal(await exists(imgs[1].url), false, 'removed photo deleted');
    assert.equal(await exists(imgs[1].thumbUrl), false, 'removed thumbnail deleted');
    assert.equal(await exists(imgs[0].url), true);

    const pub = await request(app).get('/api/projects');
    assert.deepEqual(pub.body.items[0].images.map((i) => i.url), next.map((i) => i.url));

    const eleven = await uploadMany(agent, 7);
    const tooMany = await agent.put(`/api/admin/projects/${created.body._id}`).send({ images: [...next, ...eleven] });
    assert.equal(tooMany.status, 400);

    const dup = await agent.put(`/api/admin/projects/${created.body._id}`).send({ images: [next[0], next[0]] });
    assert.equal(dup.status, 400);

    const missing = await agent
      .post('/api/admin/projects')
      .send({ title: 'Ghost', images: [{ url: `/uploads/${'a'.repeat(32)}.webp` }] });
    assert.equal(missing.status, 400);
  });

  test('placeholder titles from bulk add cannot be published until renamed', async () => {
    const { agent } = await adminAgent();
    const [img] = await uploadMany(agent, 1);
    const blocked = await agent.post('/api/admin/projects').send({ title: 'Untitled project 1', published: true, images: [img] });
    assert.equal(blocked.status, 400);
    assert.match(blocked.body.error, /real title/);

    const draft = await agent.post('/api/admin/projects').send({ title: 'Untitled project 1', published: false, images: [img] });
    assert.equal(draft.status, 201);
    const pub = await agent.put(`/api/admin/projects/${draft.body._id}`).send({ published: true });
    assert.equal(pub.status, 400);
    const renamed = await agent.put(`/api/admin/projects/${draft.body._id}`).send({ title: 'Kirana racks, Kalyan', published: true });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.body.published, true);
  });

  test('bulk publish skips placeholders, bulk unpublish, bulk delete removes files', async () => {
    const { app, agent } = await adminAgent();
    const imgs = await uploadMany(agent, 3);
    const ids = [];
    for (const [i, title] of ['Untitled project 1', 'Glass counter', 'Window grill'].entries()) {
      const r = await agent.post('/api/admin/projects').send({ title, published: false, images: [imgs[i]] });
      ids.push(r.body._id);
    }
    const pub = await agent.post('/api/admin/projects/bulk').send({ action: 'publish', ids });
    assert.equal(pub.status, 200);
    assert.equal(pub.body.updated, 2);
    assert.equal(pub.body.skipped, 1);
    assert.equal((await request(app).get('/api/projects')).body.items.length, 2);

    const unpub = await agent.post('/api/admin/projects/bulk').send({ action: 'unpublish', ids });
    assert.equal(unpub.body.updated, 2);
    assert.equal((await request(app).get('/api/projects')).body.items.length, 0);

    const del = await agent.post('/api/admin/projects/bulk').send({ action: 'delete', ids: ids.slice(0, 2) });
    assert.equal(del.body.deleted, 2);
    assert.equal(await exists(imgs[0].url), false);
    assert.equal(await exists(imgs[1].thumbUrl), false);
    assert.equal(await exists(imgs[2].url), true);
    assert.equal((await agent.get('/api/admin/projects')).body.items.length, 1);

    const bad = await agent.post('/api/admin/projects/bulk').send({ action: 'nuke', ids });
    assert.equal(bad.status, 400);
  });

  test('old single-image projects keep working (migrate on read, on save and by script)', async () => {
    const { app, agent } = await adminAgent();
    const [img] = await uploadMany(agent, 1);
    await fs.unlink(stored(img.thumbUrl)); // old uploads had no thumbnail
    // Insert like the old schema did: imageUrl only, no images array.
    const { insertedId } = await Project.collection.insertOne({
      title: 'Old rack',
      category: '',
      description: '',
      imageUrl: img.url,
      order: 0,
      published: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const pub = await request(app).get('/api/projects');
    assert.equal(pub.body.items[0].images.length, 1, 'migrated on read');
    assert.equal(pub.body.items[0].images[0].url, img.url);

    const count = await migrateProjectImages(() => {});
    assert.equal(count, 1);
    const doc = await Project.findById(insertedId).lean();
    assert.equal(doc.images[0].url, img.url);
    assert.match(doc.images[0].thumbUrl, /-thumb\.webp$/);
    assert.equal(await exists(doc.images[0].thumbUrl), true, 'thumbnail created');
    assert.equal(await migrateProjectImages(() => {}), 0, 're-run is a no-op');

    const upd = await agent.put(`/api/admin/projects/${insertedId}`).send({ title: 'Old rack, renamed' });
    assert.equal(upd.status, 200);
    assert.equal(upd.body.images[0].url, img.url);
  });
});
