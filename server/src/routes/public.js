import { Router } from 'express';
import mongoose from 'mongoose';
import { publicSettingsRouter } from './settings.js';
import { publicProjectsRouter } from './projects.js';
import { enquiriesRouter } from './enquiries.js';
import { publicGalleryRouter } from './gallery.js';

export function publicRouter() {
  const router = Router();

  router.get('/health', (_req, res) => {
    const db = mongoose.connection.readyState === 1 ? 'up' : 'down';
    res.status(db === 'up' ? 200 : 503).json({ ok: db === 'up', db, time: new Date().toISOString() });
  });

  router.use('/settings', publicSettingsRouter());
  router.use('/projects', publicProjectsRouter());
  router.use('/gallery', publicGalleryRouter());
  router.use('/enquiries', enquiriesRouter());

  return router;
}
