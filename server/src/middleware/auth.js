import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { HttpError } from './errors.js';

export function cookieOptions() {
  return {
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'lax',
    domain: config.cookieDomain,
    path: '/',
    maxAge: 8 * 60 * 60 * 1000,
  };
}

export function signToken(admin) {
  return jwt.sign({ sub: String(admin._id), email: admin.email }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
    algorithm: 'HS256',
  });
}

export function requireAuth(req, _res, next) {
  const token = req.cookies?.[config.cookieName];
  if (!token) return next(new HttpError(401, 'Please log in'));
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    req.admin = { id: payload.sub, email: payload.email };
    next();
  } catch {
    next(new HttpError(401, 'Session expired. Please log in again.'));
  }
}
