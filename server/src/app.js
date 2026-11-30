import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import mongoSanitize from 'express-mongo-sanitize';
import { config } from './config.js';
import { publicRouter } from './routes/public.js';
import { authRouter } from './routes/auth.js';
import { adminRouter } from './routes/admin.js';
import { errorHandler, notFound } from './middleware/errors.js';
import { galleryPageHtml } from './routes/galleryPage.js';
import { CLIENT_DIST, UPLOAD_DIR } from './paths.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'script-src': ["'self'", 'https://connect.facebook.net', 'https://www.googletagmanager.com'],
          'style-src': ["'self'", "'unsafe-inline'"],
          'font-src': ["'self'", 'data:'], // fonts are self-hosted (Fontsource)
          'img-src': ["'self'", 'data:', 'blob:', 'https://res.cloudinary.com', 'https://www.facebook.com', 'https://*.google-analytics.com', 'https://*.googletagmanager.com'],
          'connect-src': [
            "'self'",
            'https://*.google-analytics.com',
            'https://*.analytics.google.com',
            'https://*.googletagmanager.com',
            'https://connect.facebook.net',
            'https://www.facebook.com',
          ],
          'frame-ancestors': ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(
    cors({
      origin(origin, cb) {
        // Same-origin / server-to-server requests have no Origin header.
        if (!origin || config.clientOrigins.includes(origin)) return cb(null, true);
        // Development only: any local port (Vite moves to 5174+ when 5173 is busy).
        if (!config.isProd && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) return cb(null, true);
        return cb(null, false);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      maxAge: 600,
    })
  );

  // gzip for JSON and (one-domain deploy) the client files. Netlify / Render compress their own responses too.
  app.use(compression());
  if (!config.isTest) app.use(morgan(config.isProd ? 'combined' : 'dev'));

  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(cookieParser());
  app.use(mongoSanitize({ replaceWith: '_' }));

  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  app.use(
    '/uploads',
    (_req, res, next) => {
      res.set('Cross-Origin-Resource-Policy', 'cross-origin');
      next();
    },
    express.static(UPLOAD_DIR, { maxAge: '30d', immutable: true, index: false, dotfiles: 'deny' })
  );

  app.use('/api', publicRouter());
  app.use('/api/auth', authRouter());
  app.use('/api/admin', adminRouter());
  app.use('/api', notFound);

  // Optional one-domain deploy: serve the built React app from this server.
  if (config.serveClient && fs.existsSync(path.join(CLIENT_DIST, 'index.html'))) {
    // Hashed build files: cache for a year (must come before the general static handler).
    app.use('/assets', express.static(path.join(CLIENT_DIST, 'assets'), { maxAge: '1y', immutable: true, index: false }));
    app.use(express.static(CLIENT_DIST, { index: false, maxAge: '1h' }));
    app.get('/gallery/:slug', galleryPageHtml); // album title + cover in the HTML for link previews
    // index.html: always revalidate so a new deploy is picked up at once.
    app.get('*', (_req, res) => res.set('Cache-Control', 'no-cache').sendFile(path.join(CLIENT_DIST, 'index.html')));
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
