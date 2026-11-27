import crypto from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { Enquiry } from '../models/Enquiry.js';
import { validate } from '../middleware/validate.js';
import { ah } from '../middleware/errors.js';
import { enquirySchema } from '../validation.js';
import { notifyNewEnquiry } from '../services/mailer.js';
import { config } from '../config.js';

export function hashIp(ip) {
  return crypto.createHmac('sha256', config.jwtSecret).update(String(ip || '')).digest('hex').slice(0, 32);
}

/** Server-side channel detection (the client also sends one; we trust the stronger signal). */
export function detectChannel(data) {
  const s = `${data.utmSource} ${data.utmMedium} ${data.referrer}`.toLowerCase();
  if (/indiamart/.test(s)) return 'indiamart';
  if (/(facebook|instagram|\bfb\b|\big\b|meta)/.test(s)) return 'meta';
  if (/(whatsapp|\bwa\b)/.test(s)) return 'whatsapp';
  if (data.channel && data.channel !== 'website') return data.channel;
  if (data.utmSource) return 'other';
  return 'website';
}

export function enquiriesRouter() {
  const router = Router();

  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many enquiries from this connection. Please try again in a few minutes or contact us on WhatsApp.' },
  });

  router.post(
    '/',
    limiter,
    validate(enquirySchema),
    ah(async (req, res) => {
      const d = req.valid.body;

      // Honeypot: bots fill the hidden "website" field. Pretend success, store nothing.
      if (d.website) return res.status(201).json({ ok: true });

      const size = d.sizeLength && d.sizeWidth ? `${d.sizeLength} x ${d.sizeWidth} ft` : d.sizeLength ? `${d.sizeLength} ft` : '';

      const doc = await Enquiry.create({
        name: d.name,
        phone: d.phone,
        shopType: d.shopType,
        jobType: d.jobType,
        city: d.city,
        size,
        message: d.message,
        utmSource: d.utmSource,
        utmMedium: d.utmMedium,
        utmCampaign: d.utmCampaign,
        utmContent: d.utmContent,
        utmTerm: d.utmTerm,
        referrer: d.referrer,
        landingPath: d.landingPath,
        channel: detectChannel(d),
        ipHash: hashIp(req.ip),
        userAgent: String(req.get('user-agent') || '').slice(0, 400),
      });

      notifyNewEnquiry(doc.toObject()).catch(() => {});
      res.status(201).json({ ok: true, id: doc._id });
    })
  );

  return router;
}
