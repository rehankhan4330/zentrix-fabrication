import { Router } from 'express';
import { Setting } from '../models/Setting.js';
import { validate } from '../middleware/validate.js';
import { ah } from '../middleware/errors.js';
import { settingsSchema } from '../validation.js';

/** GET /api/settings - public, always returns every field (empty string when unknown). */
export function publicSettingsRouter() {
  const router = Router();
  router.get(
    '/',
    ah(async (_req, res) => {
      res.set('Cache-Control', 'no-cache'); // revalidate (ETag) so admin changes show at once
      res.json(await Setting.getSingleton());
    })
  );
  return router;
}

/** GET/PUT /api/admin/settings - requires auth (mounted under the admin router). */
export function adminSettingsRouter() {
  const router = Router();
  router.get(
    '/',
    ah(async (_req, res) => res.json(await Setting.getSingleton()))
  );
  router.put(
    '/',
    validate(settingsSchema),
    ah(async (req, res) => {
      await Setting.findOneAndUpdate({ key: 'site' }, { $set: req.valid.body }, { upsert: true, new: true, runValidators: true });
      res.json(await Setting.getSingleton());
    })
  );
  return router;
}
