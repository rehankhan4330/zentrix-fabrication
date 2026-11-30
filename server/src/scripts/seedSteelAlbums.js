/**
 * Adds the four "steel works" gallery albums and their reviewed photos.
 *
 *   npm run seed:steel -w server -- --dry-run   (only lists what would happen, changes nothing)
 *   npm run seed:steel -w server
 *   options: --dir=<folder>  (default: <repo>/steel-photos)
 *
 * - Creates the albums railings, glass-railing, food-carts, ss-tables-trolleys if they are missing,
 *   published, placed AFTER every existing album. Existing albums are never edited, moved or deleted.
 * - Publishes ONLY the photos listed in steelPhotos.manifest.json (each one reviewed by eye: no readable
 *   phone number, customer name or face). Files under "needsBlur", unlisted files and videos are skipped.
 * - Same pipeline as admin uploads (services/images.js saveUpload): EXIF rotate, WebP, thumbnail,
 *   Cloudinary when CLOUDINARY_* is set, local disk otherwise.
 * - Safe to run twice: each photo is keyed by a hash of its file content (AlbumItem.sourceKey).
 * Uses MONGODB_URI and CLOUDINARY_* from server/.env (never printed).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { connectDb, disconnectDb } from '../db.js';
import { Album, AlbumItem, MAX_ALBUM_ITEMS } from '../models/Album.js';
import { saveUpload } from '../services/images.js';
import { cloudinaryEnabled, safeMessage } from '../services/cloudinary.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
const MANIFEST = path.join(__dirname, 'steelPhotos.manifest.json');

export const STEEL_ALBUMS = [
  {
    slug: 'railings',
    name: 'Railings',
    description: 'Stainless steel staircase and balcony railings with round handrails and rods.',
  },
  {
    slug: 'glass-railing',
    name: 'Glass Railing',
    description: 'Toughened glass balcony railings with stainless steel frames, spigots and top rails.',
  },
  {
    slug: 'food-carts',
    name: 'Food Carts',
    description: 'Stainless steel food carts with cabinets, display tops and wheels.',
  },
  {
    slug: 'ss-tables-trolleys',
    name: 'SS Tables and Trolleys',
    description: 'Stainless steel table frames, work tables and gas cylinder trolleys.',
  },
];

const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const VIDEO_EXT = new Set(['.mp4', '.mov', '.m4v', '.avi', '.3gp', '.mkv', '.webm']);

async function readManifest(given) {
  const raw = given || JSON.parse(await fs.readFile(MANIFEST, 'utf8'));
  const slugs = new Set(STEEL_ALBUMS.map((a) => a.slug));
  const photos = (raw.photos || []).filter((p) => p && p.file && slugs.has(p.album));
  const blur = new Set((raw.needsBlur || []).map((b) => (typeof b === 'string' ? b : b.file)));
  return { photos: photos.filter((p) => !blur.has(p.file)), blur };
}

async function listDir(dir) {
  try {
    return (await fs.readdir(dir, { withFileTypes: true })).filter((d) => d.isFile()).map((d) => d.name);
  } catch {
    return null;
  }
}

export async function seedSteelAlbums({ dryRun = false, dir = path.join(REPO_ROOT, 'steel-photos'), manifest, log = console.log } = {}) {
  const stats = { albumsCreated: 0, albumsExisting: 0, uploaded: 0, alreadyThere: 0, failed: 0, wouldUpload: 0 };
  const { photos, blur } = await readManifest(manifest);
  const files = await listDir(dir);

  log(`Photo folder: ${files ? dir : `${dir} (NOT FOUND)`}`);
  log(`Storage: ${cloudinaryEnabled() ? 'Cloudinary' : 'local disk (server/uploads)'}${dryRun ? ' - DRY RUN, nothing is changed' : ''}`);

  if (files) {
    const listed = new Set(photos.map((p) => p.file));
    for (const f of files) {
      const ext = path.extname(f).toLowerCase();
      if (VIDEO_EXT.has(ext)) log(`  skip video: ${f}`);
      else if (blur.has(f)) log(`  skip (needs blur by owner): ${f}`);
      else if (IMAGE_EXT.has(ext) && !listed.has(f)) log(`  skip (not reviewed in the manifest): ${f}`);
      else if (!IMAGE_EXT.has(ext) && !listed.has(f)) log(`  skip (not a JPEG/PNG/WebP image): ${f}`);
    }
  }

  // 1. albums (after every existing album; existing ones untouched)
  const last = await Album.findOne().sort({ sortOrder: -1 }).select('sortOrder').lean();
  let nextOrder = (last?.sortOrder ?? -1) + 1;
  const albumBySlug = new Map();
  for (const def of STEEL_ALBUMS) {
    const found = await Album.findOne({ slug: def.slug }).lean();
    if (found) {
      stats.albumsExisting += 1;
      albumBySlug.set(def.slug, found);
      log(`Album "${def.slug}": exists, not changed`);
      continue;
    }
    if (dryRun) {
      log(`Album "${def.slug}": would create "${def.name}" (published, position ${nextOrder})`);
      nextOrder += 1;
      continue;
    }
    const created = await Album.create({ ...def, published: true, sortOrder: nextOrder });
    nextOrder += 1;
    stats.albumsCreated += 1;
    albumBySlug.set(def.slug, created.toObject());
    log(`Album "${def.slug}": created "${def.name}"`);
  }

  // 2. reviewed photos
  for (const p of photos) {
    const file = path.join(dir, p.file);
    let buffer;
    try {
      buffer = await fs.readFile(file);
    } catch {
      stats.failed += 1;
      log(`  MISSING file, skipped: ${p.file}`);
      continue;
    }
    const sourceKey = `steel:${crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 32)}`;
    if (await AlbumItem.exists({ sourceKey })) {
      stats.alreadyThere += 1;
      log(`  already uploaded: ${p.file}`);
      continue;
    }
    const album = albumBySlug.get(p.album);
    if (dryRun) {
      stats.wouldUpload += 1;
      log(`  would upload to ${p.album}: ${p.file} ("${p.alt || ''}")`);
      continue;
    }
    const count = await AlbumItem.countDocuments({ album: album._id });
    if (count >= MAX_ALBUM_ITEMS) {
      stats.failed += 1;
      log(`  album ${p.album} is full, skipped: ${p.file}`);
      continue;
    }
    try {
      const img = await saveUpload({ buffer, originalname: p.file }, 'gallery');
      await AlbumItem.create({
        album: album._id,
        type: 'photo',
        url: img.url,
        thumbUrl: img.thumbUrl,
        publicId: img.publicId,
        thumbPublicId: img.thumbPublicId,
        caption: String(p.alt || '').slice(0, 200),
        width: img.width,
        height: img.height,
        sortOrder: count,
        sourceKey,
      });
      stats.uploaded += 1;
      log(`  uploaded to ${p.album}: ${p.file}`);
    } catch (err) {
      stats.failed += 1;
      log(`  FAILED ${p.file}: ${safeMessage(err)}`);
    }
  }

  log(
    dryRun
      ? `Dry run: ${STEEL_ALBUMS.length - stats.albumsExisting} album(s) would be created, ${stats.wouldUpload} photo(s) would be uploaded, ${stats.alreadyThere} already uploaded. Nothing was changed.`
      : `Done: ${stats.albumsCreated} album(s) created, ${stats.albumsExisting} already there, ${stats.uploaded} photo(s) uploaded, ${stats.alreadyThere} already uploaded, ${stats.failed} failed. Nothing was deleted.`
  );
  return stats;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dryRun = process.argv.includes('--dry-run');
  const dirArg = process.argv.find((a) => a.startsWith('--dir='));
  const dir = dirArg ? path.resolve(dirArg.slice(6)) : undefined;
  connectDb()
    .then(() => seedSteelAlbums({ dryRun, ...(dir ? { dir } : {}) }))
    .then(async (s) => {
      await disconnectDb();
      process.exit(s.failed ? 1 : 0);
    })
    .catch(async (err) => {
      console.error(`seed:steel failed: ${safeMessage(err)}`);
      await disconnectDb().catch(() => {});
      process.exit(1);
    });
}
