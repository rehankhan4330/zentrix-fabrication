/**
 * Shrinks a photo in the browser before upload: longest side max 2000 px, EXIF orientation
 * applied, WebP (JPEG where the browser cannot encode WebP), quality ~0.82, aiming for < 1 MB.
 * Files already under 1 MB and 2000 px (JPEG / PNG / WebP) are sent unchanged.
 */
export const MAX_SIDE = 2000;
export const TARGET_BYTES = 1024 * 1024;
export const SERVER_MAX_BYTES = 25 * 1024 * 1024; // keep in sync with server/src/routes/projects.js

const WEB_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const HEIC_RE = /\.(heic|heif)$/i;
// Max canvas area that also works on iPhones (Safari limit is ~16.7 million pixels).
const MAX_CANVAS_AREA = 16_000_000;
// [longest side, quality] tried in order until the result is under TARGET_BYTES.
const ATTEMPTS = [
  [MAX_SIDE, 0.82],
  [MAX_SIDE, 0.72],
  [1600, 0.72],
  [1600, 0.6],
];

export class ImageReadError extends Error {}

export const isHeic = (file) => /image\/hei[cf]/i.test(file.type) || HEIC_RE.test(file.name);
export const isWebImage = (file) => WEB_TYPES.includes(file.type);

export function formatBytes(n) {
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

/** Decodes with EXIF orientation applied. Returns { img, width, height, close }. */
async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { img: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
    } catch {
      // Option not supported or decode failed: fall back to <img>, which applies EXIF in modern browsers.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return { img, width: img.naturalWidth, height: img.naturalHeight, close: () => {} };
  } catch {
    throw new ImageReadError('decode');
  } finally {
    URL.revokeObjectURL(url);
  }
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Draws src into a w x h canvas, halving in steps for a sharper downscale. */
function drawScaled(src, sw, sh, w, h, opaque) {
  let cur = src;
  let cw = sw;
  let ch = sh;
  while (cw > w * 2) {
    let nw = Math.round(cw / 2);
    if (nw * Math.round((ch * nw) / cw) > MAX_CANVAS_AREA) nw = Math.floor(cw * Math.sqrt(MAX_CANVAS_AREA / (cw * ch)));
    nw = Math.max(w, nw);
    const nh = Math.max(h, Math.round((ch * nw) / cw));
    const step = makeCanvas(nw, nh);
    const sctx = step.getContext('2d');
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(cur, 0, 0, nw, nh);
    if (cur !== src) cur.width = cur.height = 0;
    cur = step;
    cw = nw;
    ch = nh;
  }
  const out = makeCanvas(w, h);
  const ctx = out.getContext('2d');
  if (opaque) {
    ctx.fillStyle = '#ffffff'; // JPEG has no transparency
    ctx.fillRect(0, 0, w, h);
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cur, 0, 0, w, h);
  if (cur !== src) cur.width = cur.height = 0;
  return out;
}

const toBlob = (canvas, type, q) => new Promise((resolve) => canvas.toBlob(resolve, type, q));

function fit(w, h, side) {
  const k = Math.min(1, side / Math.max(w, h));
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
}

/**
 * @returns {Promise<{ file: File, width: number, height: number, compressed: boolean }>}
 * Throws ImageReadError when the browser cannot read the file (e.g. HEIC outside Safari).
 */
export async function compressImage(file) {
  const src = await decode(file);
  try {
    const { width, height } = src;
    if (isWebImage(file) && file.size <= TARGET_BYTES && Math.max(width, height) <= MAX_SIDE) {
      return { file, width, height, compressed: false };
    }

    let type = 'image/webp';
    let best = null;
    let canvas = null;
    let side = 0;
    for (const [maxSide, q] of ATTEMPTS) {
      const [w, h] = fit(width, height, maxSide);
      if (!canvas || maxSide !== side) {
        if (canvas) canvas.width = canvas.height = 0;
        canvas = drawScaled(src.img, width, height, w, h, type === 'image/jpeg');
        side = maxSide;
      }
      let blob = await toBlob(canvas, type, q);
      if (blob && type === 'image/webp' && blob.type !== 'image/webp') {
        // This browser cannot encode WebP (older Safari): switch to JPEG on a white background.
        type = 'image/jpeg';
        canvas.width = canvas.height = 0;
        canvas = drawScaled(src.img, width, height, w, h, true);
        blob = await toBlob(canvas, type, q);
      }
      if (!blob) throw new Error('encode');
      best = { blob, w, h };
      if (blob.size <= TARGET_BYTES) break;
    }
    if (canvas) canvas.width = canvas.height = 0;

    const ext = type === 'image/webp' ? 'webp' : 'jpg';
    const base = (file.name || 'photo').replace(/\.[^.]+$/, '') || 'photo';
    const out = new File([best.blob], `${base}.${ext}`, { type, lastModified: Date.now() });
    return { file: out, width: best.w, height: best.h, compressed: true };
  } finally {
    src.close();
  }
}
