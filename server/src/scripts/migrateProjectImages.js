/**
 * One-time, safe to re-run: turns old single-image projects (imageUrl only) into the
 * multi-photo format (images[0]) and creates the 600 px thumbnail for each migrated photo.
 * Nothing is deleted. The site also migrates on read, so running this is optional.
 *   npm run migrate:images -w server
 * Uses MONGODB_URI from server/.env (never printed).
 */
import { pathToFileURL } from 'node:url';
import { connectDb, disconnectDb } from '../db.js';
import { Project } from '../models/Project.js';
import { makeThumbFor } from '../services/images.js';

export async function migrateProjectImages(log = console.log) {
  const legacy = await Project.find({
    imageUrl: { $nin: ['', null] },
    $or: [{ images: { $exists: false } }, { images: { $size: 0 } }],
  }).lean();
  let migrated = 0;
  for (const p of legacy) {
    const img = { url: p.imageUrl, thumbUrl: p.imageUrl, alt: '' };
    try {
      const t = await makeThumbFor(p.imageUrl);
      if (t) Object.assign(img, t);
    } catch (err) {
      log(`  ${p._id}: thumbnail skipped (${err.message})`);
    }
    await Project.updateOne({ _id: p._id }, { $set: { images: [img] } });
    migrated += 1;
  }
  log(`Migrated ${migrated} project(s) to the multi-photo format.`);
  return migrated;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  connectDb()
    .then(() => migrateProjectImages())
    .then(() => disconnectDb())
    .then(() => process.exit(0))
    .catch(async (err) => {
      console.error(`migrate:images failed: ${err.message}`);
      await disconnectDb().catch(() => {});
      process.exit(1);
    });
}
