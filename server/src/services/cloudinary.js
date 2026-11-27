import { v2 as cloudinary } from 'cloudinary';
import { config } from '../config.js';
import { CLOUDINARY_FOLDERS, PUBLIC_ID_RE } from './imageUrls.js';

let configured = false;
function client() {
  if (!configured) {
    const c = config.cloudinary;
    cloudinary.config({ cloud_name: c.cloudName, api_key: c.apiKey, api_secret: c.apiSecret, secure: true });
    configured = true;
  }
  return cloudinary;
}

export const cloudinaryEnabled = () => config.cloudinary.enabled;

/** One-line status for the startup log. Never contains a key or secret. */
export function describeStorage() {
  if (config.cloudinary.enabled) return `project photos -> Cloudinary (folders ${Object.values(CLOUDINARY_FOLDERS).join(', ')})`;
  return `project photos -> local disk (Cloudinary ${config.cloudinary.problem})`;
}

/** Error text that is safe to log: key and secret are masked, length is capped. */
export function safeMessage(err) {
  let m = String(err?.message || err?.error?.message || err || 'unknown error');
  for (const s of [config.cloudinary.apiSecret, config.cloudinary.apiKey]) if (s) m = m.split(s).join('***');
  const code = err?.http_code || err?.error?.http_code;
  return `${code ? `HTTP ${code}: ` : ''}${m}`.slice(0, 200);
}

/** Uploads an already processed WebP buffer. publicId includes the folder, e.g. zentrix/projects/<id>. */
export function uploadBuffer(buffer, publicId, { overwrite = false } = {}) {
  return new Promise((resolve, reject) => {
    let stream;
    try {
      stream = client().uploader.upload_stream(
        {
          public_id: publicId,
          // accounts with "dynamic folders"; ignored by fixed-folder accounts
          asset_folder: publicId.slice(0, publicId.lastIndexOf('/')),
          resource_type: 'image',
          type: 'upload',
          overwrite,
          unique_filename: false,
          timeout: 60_000,
        },
        (err, result) => (err ? reject(err) : resolve(result))
      );
    } catch (err) {
      reject(err);
      return;
    }
    stream.on?.('error', reject);
    stream.end(buffer);
  });
}

/** Deletes one photo from Cloudinary. Never throws (a failed delete only leaves an unused file). */
export async function destroyImage(publicId) {
  if (!PUBLIC_ID_RE.test(publicId || '')) return false;
  if (!config.cloudinary.enabled) {
    console.warn(`[uploads] Cloudinary is not configured: could not delete ${publicId}`);
    return false;
  }
  try {
    const r = await client().uploader.destroy(publicId, { resource_type: 'image', invalidate: true });
    return r?.result === 'ok';
  } catch (err) {
    console.warn(`[uploads] Cloudinary delete failed for ${publicId}: ${safeMessage(err)}`);
    return false;
  }
}
