/**
 * Creates the admin from ADMIN_EMAIL / ADMIN_PASSWORD on server start, only if that admin
 * does not exist yet. An existing admin is never overwritten here; to change the password run
 * `npm run seed:admin` (it uses the same env values). The password is never logged.
 */
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Admin } from '../models/Admin.js';
import { config } from '../config.js';

export const MIN_PASSWORD = 10;

export async function ensureAdminFromEnv({ email, password } = config.admin, logger = console) {
  if (!email && !password) return 'skipped';
  if (!email || !password) {
    logger.warn('[admin] set BOTH ADMIN_EMAIL and ADMIN_PASSWORD to create the admin automatically');
    return 'incomplete';
  }
  if (!z.string().email().safeParse(email).success) {
    logger.warn('[admin] ADMIN_EMAIL is not a valid e-mail - admin not created');
    return 'invalid';
  }
  if (password.length < MIN_PASSWORD) {
    logger.warn(`[admin] ADMIN_PASSWORD must be at least ${MIN_PASSWORD} characters - admin not created`);
    return 'weak';
  }
  const existing = await Admin.findOne({ email }).select('+passwordHash');
  if (existing) {
    if (!(await bcrypt.compare(password, existing.passwordHash))) {
      logger.warn('[admin] ADMIN_PASSWORD differs from the saved password. Run "npm run seed:admin" to apply it.');
      return 'differs';
    }
    return 'exists';
  }
  await Admin.create({ email, passwordHash: await bcrypt.hash(password, 12) });
  logger.log(`[admin] created admin ${email} from ADMIN_EMAIL / ADMIN_PASSWORD`);
  return 'created';
}
