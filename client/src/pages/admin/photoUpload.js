import { compressImage, formatBytes, ImageReadError, isHeic, isWebImage, SERVER_MAX_BYTES } from '../../lib/compressImage.js';
import { api, uploadFile } from '../../lib/api.js';

export const MAX_PHOTOS = 10;
export const ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif';
export const PHOTO_HINT = 'JPEG, PNG or WebP. Large photos are compressed automatically. Add up to 10 photos.';
export const PLACEHOLDER_TITLE = /^untitled project \d+$/i;

export const isPickable = (file) => isHeic(file) || isWebImage(file);

/** Next free number for "Untitled project N" placeholders. */
export function nextUntitledNumber(projects) {
  let max = 0;
  for (const p of projects) {
    const m = /^untitled project (\d+)$/i.exec(p.title || '');
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max + 1;
}

/**
 * Compresses a photo in the browser. Returns { file, note }; throws Error with a message for the admin.
 * If the browser cannot compress (memory) but the file is a JPEG/PNG/WebP up to 25 MB, the original is
 * returned and the server compresses it.
 */
export async function preparePhoto(file) {
  try {
    const r = await compressImage(file);
    return { file: r.file, note: r.compressed ? `${formatBytes(file.size)} → ${formatBytes(r.file.size)}` : formatBytes(file.size) };
  } catch (err) {
    if (isHeic(file)) {
      throw new Error('This browser cannot open HEIC photos. Choose a JPEG (iPhone: Settings > Camera > Formats > Most Compatible) or use Safari.');
    }
    if (err instanceof ImageReadError) throw new Error('This file could not be read as an image. It may be damaged.');
    if (file.size <= SERVER_MAX_BYTES) return { file, note: `${formatBytes(file.size)}, compressed on the server` };
    throw new Error('Over 25 MB and could not be compressed in this browser. Please choose a smaller photo.');
  }
}

/**
 * Uploads one prepared photo. folder: 'projects' (default) or 'gallery' (album photos, own Cloudinary folder).
 * Resolves to { url, thumbUrl, width, height, bytes }.
 */
export function uploadPhoto(file, onProgress, folder = 'projects') {
  const fd = new FormData();
  fd.append('folder', folder);
  fd.append('image', file, file.name);
  return uploadFile('/api/admin/uploads', fd, { onProgress });
}

/** Deletes a photo that was uploaded but never saved in a project (the server refuses saved ones). */
export function discardUpload(url) {
  return api('/api/admin/uploads', { method: 'DELETE', body: { url } }).catch(() => {});
}
