import { config } from '../config.js';

/** Cloudinary folders. Public ids: zentrix/<projects|gallery>/<32 hex>[-thumb]. */
export const CLOUDINARY_FOLDERS = { projects: 'zentrix/projects', gallery: 'zentrix/gallery' };
export const CLOUDINARY_FOLDER = CLOUDINARY_FOLDERS.projects;
export const PUBLIC_ID_RE = /^zentrix\/(projects|gallery)\/[a-f0-9]{32}(-thumb)?$/;

/** Local-disk uploads (development, and photos saved before Cloudinary): /uploads/<32 hex>[-thumb].webp */
export const LOCAL_URL_RE = /^\/uploads\/[a-f0-9]{32}(-thumb)?\.(webp|jpg|png)$/;
const CLOUD_URL_RE =
  /^https:\/\/res\.cloudinary\.com\/([a-z0-9_-]+)\/image\/upload\/(?:v\d+\/)?(zentrix\/(?:projects|gallery)\/[a-f0-9]{32}(?:-thumb)?)\.webp$/i;

export const isLocalUrl = (url) => typeof url === 'string' && LOCAL_URL_RE.test(url);

/** Public id of one of OUR Cloudinary photos (right cloud + folder), else null. */
export function cloudinaryPublicId(url) {
  const m = typeof url === 'string' ? CLOUD_URL_RE.exec(url) : null;
  if (!m) return null;
  if (config.cloudinary.enabled && m[1].toLowerCase() !== config.cloudinary.cloudName.toLowerCase()) return null;
  return m[2];
}

/** True for photo urls this server created (local disk or our Cloudinary folders). */
export const isStoredImageUrl = (url) => isLocalUrl(url) || Boolean(cloudinaryPublicId(url));
