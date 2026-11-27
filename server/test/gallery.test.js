import { test, before, after, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import express from 'express';
import request from 'supertest';
import sharp from 'sharp';
import { setupDb, teardownDb, clearDb, makeApp, createAdmin } from './helpers.js';
import { Album, AlbumItem, ensureDefaultAlbums } from '../src/models/Album.js';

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
const exists = (url) => fsp.access(stored(url)).then(() => true, () => false);
let shade = 0;
const png = () =>
  sharp({ create: { width: 40, height: 30, channels: 3, background: { r: (shade += 7) % 255, g: 106, b: 31 } } }).png().toBuffer();

async function uploadPhotos(agent, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const r = await agent.post('/api/admin/uploads').field('folder', 'gallery').attach('image', await png(), { filename: `p${i}.png`, contentType: 'image/png' });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    out.push(r.body);
  }
  return out;
}

async function albumWithPhotos(agent, name, n, extra = {}) {
  const a = await agent.post('/api/admin/albums').send({ name, ...extra });
  assert.equal(a.status, 201, JSON.stringify(a.body));
  const photos = await uploadPhotos(agent, n);
  if (n) {
    const add = await agent.post(`/api/admin/albums/${a.body._id}/items`).send({ items: photos.map(({ url, thumbUrl, width, height }) => ({ url, thumbUrl, width, height })) });
    assert.equal(add.status, 201, JSON.stringify(add.body));
    return { album: a.body, items: add.body.items, photos };
  }
  return { album: a.body, items: [], photos };
}

describe('gallery albums', () => {
  test('default albums are seeded once, unpublished and empty', async () => {
    assert.equal(await ensureDefaultAlbums(), 4);
    assert.equal(await ensureDefaultAlbums(), 0, 'second run does nothing');
    const all = await Album.find().sort({ sortOrder: 1 }).lean();
    assert.deepEqual(all.map((a) => a.slug), ['racks', 'counters', 'glass-work', 'window-grills']);
    assert.ok(all.every((a) => a.published === false));
    assert.equal((await request(await makeApp()).get('/api/gallery')).body.items.length, 0, 'nothing public yet');
  });

  test('create (unique slug), validate, bulk add, auto cover, set cover, caption, reorder', async () => {
    const { agent } = await adminAgent();
    const bad = await agent.post('/api/admin/albums').send({ name: '' });
    assert.equal(bad.status, 400);

    const { album, items } = await albumWithPhotos(agent, 'Racks', 5, { category: 'Shop racks' });
    assert.equal(album.slug, 'racks');
    assert.equal(album.published, false);
    const dup = await agent.post('/api/admin/albums').send({ name: 'Racks' });
    assert.equal(dup.body.slug, 'racks-2');

    assert.equal(items.length, 5);
    assert.deepEqual(items.map((i) => i.sortOrder), [0, 1, 2, 3, 4]);
    assert.ok(items.every((i) => i.type === 'photo'));

    let detail = (await agent.get(`/api/admin/albums/${album._id}`)).body;
    assert.equal(detail.album.count, 5);
    assert.equal(detail.album.cover._id, items[0]._id, 'automatic cover = first photo');
    assert.equal(detail.album.autoCover, true);

    const cover = await agent.put(`/api/admin/albums/${album._id}`).send({ coverItemId: items[3]._id });
    assert.equal(cover.status, 200);
    detail = (await agent.get(`/api/admin/albums/${album._id}`)).body;
    assert.equal(detail.album.cover._id, items[3]._id);

    const other = await albumWithPhotos(agent, 'Counters', 1);
    const foreign = await agent.put(`/api/admin/albums/${album._id}`).send({ coverItemId: other.items[0]._id });
    assert.equal(foreign.status, 400, 'cover must belong to this album');

    const cap = await agent.put(`/api/admin/albums/${album._id}/items/${items[1]._id}`).send({ caption: 'Medical store wall rack' });
    assert.equal(cap.body.caption, 'Medical store wall rack');

    const order = [items[4], items[2], items[0], items[1], items[3]].map((i) => i._id);
    assert.equal((await agent.patch(`/api/admin/albums/${album._id}/items/reorder`).send({ ids: order })).status, 200);
    detail = (await agent.get(`/api/admin/albums/${album._id}`)).body;
    assert.deepEqual(detail.items.map((i) => i._id), order);

    const albums = (await agent.get('/api/admin/albums')).body.items;
    const reversed = albums.map((a) => a._id).reverse();
    await agent.patch('/api/admin/albums/reorder').send({ ids: reversed });
    assert.deepEqual((await agent.get('/api/admin/albums')).body.items.map((a) => a._id), reversed);
  });

  test('public routes show only published albums with photos; pagination; sitemap', async () => {
    const { app, agent } = await adminAgent();
    const racks = await albumWithPhotos(agent, 'Racks', 5);
    const empty = await albumWithPhotos(agent, 'Window Grills', 0);
    const draft = await albumWithPhotos(agent, 'Counters', 2);
    await agent.put(`/api/admin/albums/${racks.album._id}`).send({ published: true, description: 'Wall and island racks.' });
    await agent.put(`/api/admin/albums/${empty.album._id}`).send({ published: true });

    const list = (await request(app).get('/api/gallery')).body.items;
    assert.deepEqual(list.map((a) => a.slug), ['racks'], 'unpublished and empty albums are hidden');
    assert.equal(list[0].count, 5);
    assert.equal(list[0].cover.url, racks.photos[0].url);
    assert.equal(list[0].cover.publicId, undefined);

    assert.equal((await request(app).get('/api/gallery/window-grills')).status, 404, 'empty album hidden');
    assert.equal((await request(app).get(`/api/gallery/${draft.album.slug}`)).status, 404, 'draft hidden');
    assert.equal((await request(app).get('/api/gallery/NOT a slug')).status, 404);

    const p2 = await request(app).get('/api/gallery/racks?page=2&limit=2');
    assert.equal(p2.status, 200);
    assert.equal(p2.body.total, 5);
    assert.equal(p2.body.pages, 3);
    assert.deepEqual(p2.body.items.map((i) => i.url), racks.photos.slice(2, 4).map((p) => p.url));
    assert.equal(p2.body.album.name, 'Racks');
    assert.equal(p2.body.items[0].type, 'photo');
    assert.equal((await request(app).get('/api/gallery/racks?limit=1000')).status, 400);

    const sm = await request(app).get('/api/gallery/sitemap.xml');
    assert.equal(sm.status, 200);
    assert.match(sm.headers['content-type'], /xml/);
    assert.match(sm.text, /<loc>http:\/\/localhost:5173\/gallery\/racks<\/loc>/);
    assert.doesNotMatch(sm.text, /window-grills|counters/);
  });

  test('deleting photos and albums removes the stored files; move to another album', async () => {
    const { agent } = await adminAgent();
    const a = await albumWithPhotos(agent, 'Racks', 4);
    const b = await albumWithPhotos(agent, 'Counters', 1);

    // single delete
    const one = a.items[0];
    assert.equal((await agent.delete(`/api/admin/albums/${a.album._id}/items/${one._id}`)).status, 200);
    assert.equal(await exists(one.url), false);
    assert.equal(await exists(one.thumbUrl), false);

    // move (cover is reset when the cover photo leaves)
    await agent.put(`/api/admin/albums/${a.album._id}`).send({ coverItemId: a.items[1]._id });
    const move = await agent.post(`/api/admin/albums/${a.album._id}/items/bulk`).send({ action: 'move', ids: [a.items[1]._id, a.items[2]._id], targetAlbumId: b.album._id });
    assert.equal(move.body.moved, 2);
    const aDetail = (await agent.get(`/api/admin/albums/${a.album._id}`)).body;
    const bDetail = (await agent.get(`/api/admin/albums/${b.album._id}`)).body;
    assert.equal(aDetail.items.length, 1);
    assert.equal(aDetail.album.autoCover, true);
    assert.deepEqual(bDetail.items.map((i) => i._id), [b.items[0]._id, a.items[1]._id, a.items[2]._id], 'moved photos go to the end');
    assert.equal(await exists(a.items[1].url), true, 'moving keeps the files');
    const self = await agent.post(`/api/admin/albums/${a.album._id}/items/bulk`).send({ action: 'move', ids: [a.items[3]._id], targetAlbumId: a.album._id });
    assert.equal(self.status, 400);
    const noTarget = await agent.post(`/api/admin/albums/${a.album._id}/items/bulk`).send({ action: 'move', ids: [a.items[3]._id] });
    assert.equal(noTarget.status, 400);

    // bulk delete
    const del = await agent.post(`/api/admin/albums/${b.album._id}/items/bulk`).send({ action: 'delete', ids: [a.items[1]._id, b.items[0]._id] });
    assert.equal(del.body.deleted, 2);
    assert.equal(await exists(a.items[1].url), false);
    assert.equal(await exists(b.items[0].thumbUrl), false);
    assert.equal(await exists(a.items[2].url), true);

    // album delete removes every photo
    const gone = await agent.delete(`/api/admin/albums/${b.album._id}`);
    assert.equal(gone.body.deletedPhotos, 1);
    assert.equal(await exists(a.items[2].url), false);
    assert.equal(await AlbumItem.countDocuments({ album: b.album._id }), 0);
  });

  test('limits and safety: 300 photos per album, 50 per request, a photo cannot be discarded or reused', async () => {
    const { agent } = await adminAgent();
    const a = await albumWithPhotos(agent, 'Racks', 1);

    // a saved album photo cannot be discarded through the uploads route, nor attached twice
    const refused = await agent.delete('/api/admin/uploads').send({ url: a.items[0].url });
    assert.equal(refused.status, 409);
    const reuse = await agent.post(`/api/admin/albums/${a.album._id}/items`).send({ items: [{ url: a.items[0].url }] });
    assert.equal(reuse.status, 409);

    const tooMany = await agent.post(`/api/admin/albums/${a.album._id}/items`).send({ items: Array.from({ length: 51 }, () => ({ url: a.items[0].url })) });
    assert.equal(tooMany.status, 400);

    const filler = Array.from({ length: 299 }, (_, i) => ({ album: a.album._id, type: 'photo', url: `/uploads/${String(i).padStart(32, '0')}.webp`, sortOrder: i + 1 }));
    await AlbumItem.insertMany(filler);
    const [extra] = await uploadPhotos(agent, 1);
    const full = await agent.post(`/api/admin/albums/${a.album._id}/items`).send({ items: [{ url: extra.url, thumbUrl: extra.thumbUrl }] });
    assert.equal(full.status, 400);
    assert.match(full.body.error, /full \(300 photos\)/);
  });

  test('album page HTML carries the album title and cover for link previews (one-domain deploy)', { skip: !fs.existsSync(path.resolve('..', 'client', 'dist', 'index.html')) }, async () => {
    const { agent } = await adminAgent();
    const r = await albumWithPhotos(agent, 'Glass Work', 2);
    await agent.put(`/api/admin/albums/${r.album._id}`).send({ published: true });
    const { galleryPageHtml } = await import('../src/routes/galleryPage.js');
    const site = express();
    site.get('/gallery/:slug', galleryPageHtml);
    site.get('*', (_req, res) => res.send('spa'));
    const page = await request(site).get('/gallery/glass-work');
    assert.equal(page.status, 200);
    assert.match(page.text, /<title>Glass Work photos \| Zentrix Fabrication<\/title>/);
    assert.match(page.text, new RegExp(`og:image" content="http://localhost:5173${r.photos[0].url}"`));
    assert.equal((page.text.match(/og:image/g) || []).length, 1, 'site-wide og:image replaced');
    assert.equal((await request(site).get('/gallery/nope')).text, 'spa');
  });
});
