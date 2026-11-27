/**
 * Copies every project photo that is still on the local disk (/uploads/...) to Cloudinary
 * (zentrix/projects/<same id> + <id>-thumb) and points the project at the Cloudinary urls.
 * Safe to re-run: photos already on Cloudinary are skipped, public ids are fixed, nothing local is deleted.
 * Also converts old single-photo projects (imageUrl only).
 *   npm run migrate:cloudinary -w server -- --dry-run   (only lists what would happen)
 *   npm run migrate:cloudinary -w server
 * Uses MONGODB_URI and CLOUDINARY_* from server/.env (never printed).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { config } from '../config.js';
import { connectDb, disconnectDb } from '../db.js';
import { Project, withImages } from '../models/Project.js';
import { AlbumItem } from '../models/Album.js';
import { localFile, makeThumbBuffer, processImage } from '../services/images.js';
import { CLOUDINARY_FOLDERS, isLocalUrl } from '../services/imageUrls.js';
import { cloudinaryEnabled, safeMessage, uploadBuffer } from '../services/cloudinary.js';

const readLocal = (url) => (isLocalUrl(url) ? fs.readFile(localFile(url)).catch(() => null) : Promise.resolve(null));

async function migratePhoto(img, folder = CLOUDINARY_FOLDERS.projects) {
  const buf = await readLocal(img.url);
  if (!buf) return { status: 'missing' };
  const id = path.basename(img.url).replace(/\.(webp|jpg|png)$/, '');
  let full = buf;
  let thumb = null;
  let { width, height } = img;
  if (!img.url.endsWith('.webp')) {
    // Very old upload stored without re-encoding: run it through the normal pipeline first.
    const p = await processImage(buf);
    ({ full, thumb, width, height } = p);
  }
  if (!thumb && img.thumbUrl && img.thumbUrl !== img.url) thumb = await readLocal(img.thumbUrl);
  if (!thumb) thumb = await makeThumbBuffer(full);
  if (!width || !height) ({ width, height } = await sharp(full).metadata());

  const base = `${folder}/${id}`;
  const up = await uploadBuffer(full, base, { overwrite: true });
  const upThumb = await uploadBuffer(thumb, `${base}-thumb`, { overwrite: true });
  return {
    status: 'uploaded',
    image: { ...img, url: up.secure_url, thumbUrl: upThumb.secure_url, publicId: up.public_id, thumbPublicId: upThumb.public_id, width, height },
  };
}

export async function migrateToCloudinary({ dryRun = false, log = console.log } = {}) {
  if (!dryRun && !cloudinaryEnabled()) {
    throw new Error(`Cloudinary ${config.cloudinary.problem}. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET first.`);
  }
  const stats = { projects: 0, albumPhotos: 0, uploaded: 0, alreadyInCloud: 0, missing: 0, failed: 0, wouldUpload: 0 };
  const docs = await Project.find().lean();
  for (const p of docs) {
    const images = withImages(p).images;
    const next = [];
    let changed = false;
    for (const img of images) {
      if (!isLocalUrl(img.url)) {
        stats.alreadyInCloud += 1;
        next.push(img);
        continue;
      }
      if (dryRun) {
        const exists = Boolean(await readLocal(img.url));
        if (exists) stats.wouldUpload += 1;
        else stats.missing += 1;
        log(`  ${exists ? 'would upload' : 'MISSING file, would skip'}: ${img.url} ("${p.title}")`);
        next.push(img);
        continue;
      }
      try {
        const r = await migratePhoto(img);
        if (r.status === 'missing') {
          stats.missing += 1;
          log(`  missing file, kept as is: ${img.url} ("${p.title}")`);
          next.push(img);
        } else {
          stats.uploaded += 1;
          changed = true;
          next.push(r.image);
        }
      } catch (err) {
        stats.failed += 1;
        log(`  FAILED ${img.url} ("${p.title}"): ${safeMessage(err)}`);
        next.push(img);
      }
    }
    if (changed) {
      await Project.updateOne({ _id: p._id }, { $set: { images: next, imageUrl: next[0]?.url || '' } });
      stats.projects += 1;
    }
  }

  // Gallery album photos -> zentrix/gallery
  const items = await AlbumItem.find({ type: 'photo' }).lean();
  for (const it of items) {
    if (!isLocalUrl(it.url)) {
      stats.alreadyInCloud += 1;
      continue;
    }
    const exists = Boolean(await readLocal(it.url));
    if (dryRun) {
      if (exists) stats.wouldUpload += 1;
      else stats.missing += 1;
      log(`  ${exists ? 'would upload' : 'MISSING file, would skip'}: ${it.url} (album photo)`);
      continue;
    }
    if (!exists) {
      stats.missing += 1;
      log(`  missing file, kept as is: ${it.url} (album photo)`);
      continue;
    }
    try {
      const r = await migratePhoto(it, CLOUDINARY_FOLDERS.gallery);
      const { url, thumbUrl, publicId, thumbPublicId, width, height } = r.image;
      await AlbumItem.updateOne({ _id: it._id }, { $set: { url, thumbUrl, publicId, thumbPublicId, width, height } });
      stats.uploaded += 1;
      stats.albumPhotos += 1;
    } catch (err) {
      stats.failed += 1;
      log(`  FAILED ${it.url} (album photo): ${safeMessage(err)}`);
    }
  }
  log(
    dryRun
      ? `Dry run: ${stats.wouldUpload} photo(s) would be uploaded, ${stats.alreadyInCloud} already on Cloudinary, ${stats.missing} missing locally. Nothing was changed.`
      : `Uploaded ${stats.uploaded} photo(s): ${stats.projects} project(s), ${stats.albumPhotos} album photo(s). Already on Cloudinary: ${stats.alreadyInCloud}. Missing locally: ${stats.missing}. Failed: ${stats.failed}. Local files were not deleted.`
  );
  return stats;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dryRun = process.argv.includes('--dry-run');
  connectDb()
    .then(() => migrateToCloudinary({ dryRun }))
    .then(async (s) => {
      await disconnectDb();
      process.exit(s.failed ? 1 : 0);
    })
    .catch(async (err) => {
      console.error(`migrate:cloudinary failed: ${safeMessage(err)}`);
      await disconnectDb().catch(() => {});
      process.exit(1);
    });
}
