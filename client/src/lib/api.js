const RAW_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
// Development: a local API address (e.g. http://localhost:5000) is reached through the Vite dev proxy
// (relative /api). A direct cross-origin call only passes the server's CORS check when the page runs on
// exactly the allowed port, and Vite moves to 5174, 5175 ... whenever 5173 is busy.
const BASE = import.meta.env.DEV && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(RAW_BASE) ? '' : RAW_BASE;

export class ApiError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields || {};
  }
}

/** Absolute URL for an uploaded file path such as /uploads/abc.webp. */
export function assetUrl(path) {
  if (!path) return '';
  if (/^https?:\/\//.test(path)) return path;
  return `${BASE}${path}`;
}

export async function api(path, { method = 'GET', body, form, signal } = {}) {
  const opts = { method, credentials: 'include', signal, headers: {} };
  if (form) {
    opts.body = form;
  } else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(`${BASE}${path}`, opts);
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError(0, 'Could not reach the server. Check your internet connection and try again.');
  }
  const type = res.headers.get('content-type') || '';
  const data = type.includes('application/json') ? await res.json().catch(() => ({})) : null;
  if (!res.ok) {
    throw new ApiError(res.status, data?.error || `Request failed (${res.status})`, data?.fields);
  }
  return data;
}

/** Multipart upload with progress (fetch cannot report upload progress). onProgress(0..1). */
export function uploadFile(path, form, { onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE}${path}`);
    xhr.withCredentials = true;
    xhr.responseType = 'json';
    if (onProgress) xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      const data = xhr.response || {};
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new ApiError(xhr.status, data.error || `Upload failed (${xhr.status})`, data.fields));
    };
    xhr.onerror = () => reject(new ApiError(0, 'Could not reach the server. Check your internet connection and try again.'));
    xhr.send(form);
  });
}

export function downloadUrl(path) {
  return `${BASE}${path}`;
}
