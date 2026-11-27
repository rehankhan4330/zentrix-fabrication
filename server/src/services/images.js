import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import sharp from 'sharp';
import { HttpError } from '../middleware/errors.js';
import { UPLOAD_DIR } from '../paths.js';

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];
const EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
// Raw upload limit per file. The admin page compresses photos to ~1 MB in the browser first;
// this only matters when the browser could not (keep in sync with client/src/lib/compressImage.js).
export const MAX_UPLOAD_MB = 25;
const MAX_PX = 2000; // longest side of the stored image
const THUMB_PX = 600; // thumbnail width (cards, admin, lightbox strip)
const TARGET_BYTES = 1024 * 1024;
const QUALITIES = [82, 72, 62]; // lower quality only if the WebP is still over ~1 MB

const TYPE_ERROR = 'Only JPEG, PNG or WebP images are allowed';
const READ_ERROR = 'This image could not be read. It may be damaged. Please try another photo.';

/** Paths the API hands out: /uploads/<32 hex>.webp and /uploads/<32 hex>-thumb.webp (old uploads: .jpg/.png). */
export const UPLOAD_URL_RE = /^\/uploads\/[a-f0-9]{32}(-thumb)?\.(webp|jpg|png)$/;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024, files: 1, fields: 5 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    // Some phones send names without an extension; the file signature is checked later anyway.
    if (ALLOWED.includes(file.mimetype) && (!ext || EXTENSIONS.includes(ext))) cb(null, true);
    else cb(new HttpError(400, TYPE_ERROR));
  },
});

/** multer single-file middleware (field "image") with a clear message for files over the limit. */
export function imageUpload(req, res, next) {
  upload.single('image')(req, res, (err) => {
    if (err?.code === 'LIMIT_FILE_SIZE') {
      return next(new HttpError(413, `Image is larger than ${MAX_UPLOAD_MB} MB. Please choose a smaller photo.`));
    }
    next(err);
  });
}

/** Checks the real file signature, not only the declared mimetype. */
function sniff(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return null;
}

// failOn 'error': reject broken files, but accept phone JPEGs with harmless warnings.
// limitInputPixels: sharp's default cap (~268 MP) so 100-200 MP phone photos still work.
const open = (buffer) => sharp(buffer, { failOn: 'error', limitInputPixels: 268_402_689 }).rotate();

/**
 * Re-encodes an upload: EXIF auto-rotate, max 2000 px longest side, WebP q82 (lower only if
 * still over ~1 MB), all metadata stripped (sharp drops it by default). Plus a 600 px thumbnail.
 */
export async function processImage(buffer) {
  try {
    let full;
    for (const quality of QUALITIES) {
      full = await open(buffer)
        .resize({ width: MAX_PX, height: MAX_PX, fit: 'inside', withoutEnlargement: true })
        .webp({ quality })
        .toBuffer({ resolveWithObject: true });
      if (full.data.length <= TARGET_BYTES) break;
    }
    const thumb = await sharp(full.data).resize({ width: THUMB_PX, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
    return { full: full.data, thumb, width: full.info.width, height: full.info.height };
  } catch {
    throw new HttpError(400, READ_ERROR);
  }
}

/** Validates, compresses and stores an uploaded file. Returns the image item for a project. */
export async function saveUpload(file) {
  if (!file) throw new HttpError(400, 'Please choose an image');
  const kind = sniff(file.buffer);
  if (!kind || !ALLOWED.includes(kind)) throw new HttpError(400, TYPE_ERROR);

  const img = await processImage(file.buffer);
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const id = crypto.randomBytes(16).toString('hex');
  await fs.writeFile(path.join(UPLOAD_DIR, `${id}.webp`), img.full);
  await fs.writeFile(path.join(UPLOAD_DIR, `${id}-thumb.webp`), img.thumb);
  return {
    url: `/uploads/${id}.webp`,
    thumbUrl: `/uploads/${id}-thumb.webp`,
    width: img.width,
    height: img.height,
    bytes: img.full.length,
  };
}

const fileOf = (url) => (typeof url === 'string' && UPLOAD_URL_RE.test(url) ? path.join(UPLOAD_DIR, path.basename(url)) : null);

export async function uploadExists(url) {
  const f = fileOf(url);
  if (!f) return false;
  return fs.access(f).then(
    () => true,
    () => false
  );
}

/** Deletes a stored photo and its thumbnail. Ignores anything that is not one of our upload paths. */
export async function removeUpload(img) {
  for (const url of new Set([img?.url, img?.thumbUrl])) {
    const f = fileOf(url);
    if (f) await fs.unlink(f).catch(() => {});
  }
}

/** Creates a thumbnail for an existing stored photo (used to migrate old single-image projects). */
export async function makeThumbFor(url) {
  const f = fileOf(url);
  if (!f) return null;
  const buf = await fs.readFile(f);
  const meta = await sharp(buf).metadata();
  const name = `${path.basename(url).replace(/\.(webp|jpg|png)$/, '')}-thumb.webp`;
  const thumb = await sharp(buf).rotate().resize({ width: THUMB_PX, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
  await fs.writeFile(path.join(UPLOAD_DIR, name), thumb);
  return { thumbUrl: `/uploads/${name}`, width: meta.width, height: meta.height };
}
