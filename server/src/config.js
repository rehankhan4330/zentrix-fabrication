import 'dotenv/config';
import crypto from 'node:crypto';

const env = process.env;
const isProd = env.NODE_ENV === 'production';
const isTest = env.NODE_ENV === 'test';

let jwtSecret = env.JWT_SECRET || '';
if (!jwtSecret || jwtSecret.length < 32) {
  if (isProd) {
    throw new Error('JWT_SECRET must be set (at least 32 characters) in production.');
  }
  // Dev/test only: a throw-away secret so the app can start. Sessions reset on restart.
  jwtSecret = crypto.randomBytes(32).toString('hex');
  if (!isTest) console.warn('[config] JWT_SECRET missing or short - using a temporary random secret (dev only).');
}

function parseTrustProxy(v) {
  if (v === undefined || v === '') return 'loopback';
  if (v === 'true') return true;
  if (/^\d+$/.test(v)) return Number(v);
  return v;
}

export const config = {
  env: env.NODE_ENV || 'development',
  isProd,
  isTest,
  port: Number(env.PORT) || 5000,
  mongoUri: env.MONGODB_URI || '',
  jwtSecret,
  jwtExpiresIn: '8h',
  cookieName: 'zx_admin',
  cookieDomain: env.ADMIN_COOKIE_DOMAIN || undefined,
  clientOrigins: (env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean),
  trustProxy: parseTrustProxy(env.TRUST_PROXY),
  serveClient: env.SERVE_CLIENT === '1' || env.SERVE_CLIENT === 'true',
  /** Lead notification e-mails. MAIL_TRANSPORT: resend | smtp | console | none */
  mail: {
    transport: (env.MAIL_TRANSPORT || (env.RESEND_API_KEY ? 'resend' : env.SMTP_HOST ? 'smtp' : 'none')).trim().toLowerCase(),
    resendApiKey: env.RESEND_API_KEY || '',
    from: env.MAIL_FROM || env.SMTP_FROM || '',
    notify: env.LEAD_NOTIFY_EMAIL || env.NOTIFY_EMAIL || '',
  },
  smtp: {
    host: env.SMTP_HOST || '',
    port: Number(env.SMTP_PORT) || 587,
    user: env.SMTP_USER || '',
    pass: env.SMTP_PASS || '',
  },
  /** Optional: admin created automatically on start when it does not exist yet. */
  admin: {
    email: (env.ADMIN_EMAIL || '').trim().toLowerCase(),
    password: env.ADMIN_PASSWORD || '',
  },
};
