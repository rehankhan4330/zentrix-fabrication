import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fsp from 'node:fs/promises';
import sharp from 'sharp';
import { setupDb, teardownDb, clearDb } from './helpers.js';
import { Album, AlbumItem, ensureDefaultAlbums } from '../src/models/Album.js';
import { seedSteelAlbums, STEEL_ALBUMS } from '../src/scripts/seedSteelAlbums.js';

before(setupDb);
after(teardownDb);
beforeEach(clearDb);

const quiet = () => {};

async function photoDir() {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'zx-steel-'));
  const jpg = (r) => sharp({ create: { width: 60, height: 40, channels: 3, background: { r, g: 120, b: 40 } } }).jpeg().toBuffer();
  await fsp.writeFile(path.join(dir, 'rail.jpg'), await jpg(10));
  await fsp.writeFile(path.join(dir, 'cart.jpg'), await jpg(90));
  await fsp.writeFile(path.join(dir, 'face.jpg'), await jpg(170));
  await fsp.writeFile(path.join(dir, 'clip.mp4'), Buffer.from('not a real video'));
  return dir;
}

const manifest = {
  photos: [
    { file: 'rail.jpg', album: 'railings', alt: 'Stainless steel staircase railing with horizontal rods' },
    { file: 'cart.jpg', album: 'food-carts', alt: 'Stainless steel food cart with glass display top' },
    { file: 'face.jpg', album: 'railings', alt: 'listed by mistake but marked for blur' },
  ],
  needsBlur: [{ file: 'face.jpg', reason: 'face visible' }],
};

test('dry run changes nothing', async () => {
  await ensureDefaultAlbums();
  const dir = await photoDir();
  const s = await seedSteelAlbums({ dryRun: true, dir, manifest, log: quiet });
  assert.equal(s.wouldUpload, 2);
  assert.equal(await Album.countDocuments(), 4);
  assert.equal(await AlbumItem.countDocuments(), 0);
});

test('creates the 4 albums after the existing ones, uploads reviewed photos only, and is idempotent', async () => {
  await ensureDefaultAlbums();
  const before = await Album.find().sort({ sortOrder: 1 }).lean();
  const dir = await photoDir();

  const first = await seedSteelAlbums({ dir, manifest, log: quiet });
  assert.equal(first.albumsCreated, 4);
  assert.equal(first.uploaded, 2); // face.jpg (needs blur) and the video are skipped

  const all = await Album.find().sort({ sortOrder: 1, createdAt: 1 }).lean();
  assert.deepEqual(
    all.map((a) => a.slug),
    [...before.map((a) => a.slug), ...STEEL_ALBUMS.map((a) => a.slug)]
  );
  // existing albums untouched
  for (const a of before) {
    const now = all.find((x) => String(x._id) === String(a._id));
    assert.equal(now.sortOrder, a.sortOrder);
    assert.equal(now.published, a.published);
    assert.equal(now.updatedAt.getTime(), a.updatedAt.getTime());
  }
  const rail = await AlbumItem.findOne({ caption: /staircase railing/ }).lean();
  assert.ok(rail.url && rail.thumbUrl);

  const second = await seedSteelAlbums({ dir, manifest, log: quiet });
  assert.equal(second.albumsCreated, 0);
  assert.equal(second.uploaded, 0);
  assert.equal(second.alreadyThere, 2);
  assert.equal(await Album.countDocuments(), 8);
  assert.equal(await AlbumItem.countDocuments(), 2);
});
