import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { Admin } from '../models/Admin.js';
import { validate } from '../middleware/validate.js';
import { ah, HttpError } from '../middleware/errors.js';
import { cookieOptions, requireAuth, signToken } from '../middleware/auth.js';
import { loginSchema } from '../validation.js';
import { config } from '../config.js';

// Used when the e-mail does not exist so response time does not reveal valid accounts.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

export function authRouter() {
  const router = Router();

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: { error: 'Too many login attempts. Please wait 15 minutes.' },
  });

  router.post(
    '/login',
    loginLimiter,
    validate(loginSchema),
    ah(async (req, res) => {
      const { email, password } = req.valid.body;
      const admin = await Admin.findOne({ email }).select('+passwordHash');
      const ok = await bcrypt.compare(password, admin?.passwordHash || DUMMY_HASH);
      if (!admin || !ok) throw new HttpError(401, 'Wrong e-mail or password');
      res.cookie(config.cookieName, signToken(admin), cookieOptions());
      res.json({ email: admin.email });
    })
  );

  router.post('/logout', (_req, res) => {
    const { maxAge, ...opts } = cookieOptions();
    res.clearCookie(config.cookieName, opts);
    res.json({ ok: true });
  });

  router.get('/me', requireAuth, (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ email: req.admin.email });
  });

  return router;
}
