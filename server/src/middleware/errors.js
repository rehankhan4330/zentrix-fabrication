import { config } from '../config.js';

export class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    if (fields) this.fields = fields;
  }
}

/** Wraps an async route handler so rejected promises reach the error handler (Express 4). */
export const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export function notFound(_req, _res, next) {
  next(new HttpError(404, 'Not found'));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  let status = err.status || err.statusCode || 500;
  let message = err.message || 'Something went wrong';

  if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Request is too large';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Invalid JSON';
  } else if (err.name === 'MulterError') {
    status = 400;
    message = err.code === 'LIMIT_FILE_SIZE' ? 'File is too large' : 'Upload failed';
  } else if (err.name === 'CastError') {
    status = 400;
    message = 'Invalid id';
  }

  if (status >= 500 && !err.expose) {
    // Log server-side only. Never send stack traces to the client.
    if (!config.isTest) console.error('[error]', err.message, config.isProd ? '' : err.stack);
    message = 'Something went wrong. Please try again.';
  }

  const body = { error: message };
  if (err.fields) body.fields = err.fields;
  res.status(status).json(body);
}
