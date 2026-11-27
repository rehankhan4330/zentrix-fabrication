import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import sharp from 'sharp';
import { HttpError } from '../middleware/errors.js';
import { UPLOAD_DIR } from '../paths.js';
import { CLOUDINARY_FOLDERS, LOCAL_URL_RE, cloudinaryPublicId, isLocalUrl } from './imageUrls.js';
import { cloudinaryEnabled, destroyImage, safeMessage, uploadBuffer } from './cloudinary.js';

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
const CLOUD_ERROR = 'Could not save the photo to cloud storage (Cloudinary). Please try again in a minute.';

/** 502 with a message the admin may see (the error handler hides other 5xx messages). */
const cloudError = () => Object.assign(new HttpError(502, CLOUD_ERROR), { expose: true });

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
    const thumb = await makeThumbBuffer(full.data);
    return { full: full.data, thumb, width: full.info.width, height: full.info.height };
  } catch {
    throw new HttpError(400, READ_ERROR);
  }
}

/** 600 px wide WebP thumbnail of an (already rotated) image buffer. */
export const makeThumbBuffer = (buffer) =>
  sharp(buffer).rotate().resize({ width: THUMB_PX, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();

/** Uploads the processed photo + thumbnail to Cloudinary (zentrix/<folder>/<id> and <id>-thumb). */
async function storeInCloudinary(id, img, folder) {
  const base = `${CLOUDINARY_FOLDERS[folder] || CLOUDINARY_FOLDERS.projects}/${id}`;
  let full;
  try {
    full = await uploadBuffer(img.full, base);
    if (!cloudinaryPublicId(full.secure_url)) throw new Error('unexpected Cloudinary URL format (check the folder settings)');
    const thumb = await uploadBuffer(img.thumb, `${base}-thumb`);
    if (!cloudinaryPublicId(thumb.secure_url)) throw new Error('unexpected Cloudinary URL format (check the folder settings)');
    return {
      url: full.secure_url,
      thumbUrl: thumb.secure_url,
      publicId: full.public_id,
      thumbPublicId: thumb.public_id,
      width: img.width,
      height: img.height,
      bytes: img.full.length,
    };
  } catch (err) {
    console.error(`[uploads] Cloudinary upload failed: ${safeMessage(err)}`);
    if (full?.public_id) await destroyImage(full.public_id);
    throw cloudError();
  }
}

/**
 * Validates, compresses and stores an uploaded file: Cloudinary when configured (folder
 * "projects" or "gallery"), otherwise the local disk (development / tests). Returns the image item.
 */
export async function saveUpload(file, folder = 'projects') {
  if (!file) throw new HttpError(400, 'Please choose an image');
  const kind = sniff(file.buffer);
  if (!kind || !ALLOWED.includes(kind)) throw new HttpError(400, TYPE_ERROR);

  const img = await processImage(file.buffer);
  const id = crypto.randomBytes(16).toString('hex');
  if (cloudinaryEnabled()) return storeInCloudinary(id, img, folder);

  await fs.mkdir(UPLOAD_DIR, { recursive: true });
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

/** Absolute path of a local-disk upload, or null for anything else. */
export const localFile = (url) => (typeof url === 'string' && LOCAL_URL_RE.test(url) ? path.join(UPLOAD_DIR, path.basename(url)) : null);

/** Local photos must exist on disk; Cloudinary urls are already checked to be ours (cloud + folder). */
export async function uploadExists(url) {
  if (!isLocalUrl(url)) return Boolean(cloudinaryPublicId(url));
  return fs.access(localFile(url)).then(
    () => true,
    () => false
  );
}

/**
 * Every photo a project or album refers to must be one we stored (uploaded first via
 * /api/admin/uploads). Cloudinary publicIds are derived from the urls here, never taken from the request.
 */
export async function prepareStoredImages(images) {
  for (const img of images) {
    if (!(await uploadExists(img.url))) {
      throw new HttpError(400, 'A photo was not found on the server. Please remove it and upload it again.', {
        images: 'A photo is missing on the server',
      });
    }
    if (img.thumbUrl && !(await uploadExists(img.thumbUrl))) img.thumbUrl = '';
    img.publicId = cloudinaryPublicId(img.url) || undefined;
    img.thumbPublicId = cloudinaryPublicId(img.thumbUrl) || undefined;
  }
  return images;
}

/**
 * Deletes a stored photo and its thumbnail: Cloudinary destroy for cloud photos, unlink for
 * local ones. Ignores anything that is not one of our photos. Never throws.
 */
export async function removeUpload(img) {
  const ids = new Set([img?.publicId || cloudinaryPublicId(img?.url), img?.thumbPublicId || cloudinaryPublicId(img?.thumbUrl)]);
  for (const id of ids) if (id) await destroyImage(id);
  for (const url of new Set([img?.url, img?.thumbUrl])) {
    const f = localFile(url);
    if (f) await fs.unlink(f).catch(() => {});
  }
}

/** Creates a thumbnail for an existing stored photo (used to migrate old single-image projects). */
export async function makeThumbFor(url) {
  const f = localFile(url);
  if (!f) return null;
  const buf = await fs.readFile(f);
  const meta = await sharp(buf).metadata();
  const name = `${path.basename(url).replace(/\.(webp|jpg|png)$/, '')}-thumb.webp`;
  const thumb = await sharp(buf).rotate().resize({ width: THUMB_PX, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
  await fs.writeFile(path.join(UPLOAD_DIR, name), thumb);
  return { thumbUrl: `/uploads/${name}`, width: meta.width, height: meta.height };
}
