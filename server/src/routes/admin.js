import { Router } from 'express';
import mongoose from 'mongoose';
import { Enquiry } from '../models/Enquiry.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ah, HttpError } from '../middleware/errors.js';
import { enquiryUpdateSchema, listQuerySchema } from '../validation.js';
import { adminSettingsRouter } from './settings.js';
import { adminProjectsRouter, adminUploadsRouter } from './projects.js';
import { adminAlbumsRouter } from './gallery.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function buildFilter(q) {
  const f = {};
  if (q.status) f.status = q.status;
  if (q.channel) f.channel = q.channel;
  if (q.jobType) f.jobType = q.jobType;
  if (q.from || q.to) {
    f.createdAt = {};
    if (q.from) f.createdAt.$gte = new Date(`${q.from}T00:00:00.000Z`);
    if (q.to) f.createdAt.$lte = new Date(`${q.to}T23:59:59.999Z`);
  }
  if (q.q) {
    const rx = new RegExp(escapeRegex(q.q), 'i');
    f.$or = [{ name: rx }, { phone: rx }, { city: rx }, { message: rx }, { notes: rx }];
  }
  return f;
}

const CSV_COLUMNS = [
  'createdAt', 'name', 'phone', 'jobType', 'shopType', 'city', 'size', 'message', 'status', 'notes',
  'channel', 'utmSource', 'utmMedium', 'utmCampaign', 'utmContent', 'utmTerm', 'referrer', 'landingPath',
];

/** Quotes a CSV cell and neutralises spreadsheet formula injection. */
function csvCell(v) {
  let s = v instanceof Date ? v.toISOString() : String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

function checkId(id) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid id');
}

export function adminRouter() {
  const router = Router();
  router.use(requireAuth);
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get(
    '/stats',
    ah(async (_req, res) => {
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const [newCount, contacted, wonThisMonth, total, latest] = await Promise.all([
        Enquiry.countDocuments({ status: 'new' }),
        Enquiry.countDocuments({ status: 'contacted' }),
        Enquiry.countDocuments({ status: 'won', updatedAt: { $gte: monthStart } }),
        Enquiry.countDocuments({}),
        Enquiry.find().sort({ createdAt: -1 }).limit(10).select('-ipHash -userAgent').lean(),
      ]);
      res.json({ new: newCount, contacted, wonThisMonth, total, latest });
    })
  );

  router.get(
    '/enquiries',
    validate(listQuerySchema, 'query'),
    ah(async (req, res) => {
      const q = req.valid.query;
      const filter = buildFilter(q);
      const [items, total] = await Promise.all([
        Enquiry.find(filter)
          .sort({ createdAt: -1 })
          .skip((q.page - 1) * q.limit)
          .limit(q.limit)
          .select('-ipHash -userAgent')
          .lean(),
        Enquiry.countDocuments(filter),
      ]);
      res.json({ items, total, page: q.page, pages: Math.max(1, Math.ceil(total / q.limit)) });
    })
  );

  router.get(
    '/enquiries/export.csv',
    validate(listQuerySchema.omit({ page: true, limit: true }), 'query'),
    ah(async (req, res) => {
      const rows = await Enquiry.find(buildFilter(req.valid.query)).sort({ createdAt: -1 }).limit(20000).lean();
      const lines = [CSV_COLUMNS.join(',')];
      for (const r of rows) lines.push(CSV_COLUMNS.map((c) => csvCell(r[c])).join(','));
      const stamp = new Date().toISOString().slice(0, 10);
      res.set('Content-Type', 'text/csv; charset=utf-8');
      res.set('Content-Disposition', `attachment; filename="zentrix-enquiries-${stamp}.csv"`);
      res.send(`﻿${lines.join('\r\n')}`);
    })
  );

  router.patch(
    '/enquiries/:id',
    validate(enquiryUpdateSchema),
    ah(async (req, res) => {
      checkId(req.params.id);
      const doc = await Enquiry.findByIdAndUpdate(req.params.id, { $set: req.valid.body }, { new: true, runValidators: true })
        .select('-ipHash -userAgent')
        .lean();
      if (!doc) throw new HttpError(404, 'Enquiry not found');
      res.json(doc);
    })
  );

  router.delete(
    '/enquiries/:id',
    ah(async (req, res) => {
      checkId(req.params.id);
      const doc = await Enquiry.findByIdAndDelete(req.params.id);
      if (!doc) throw new HttpError(404, 'Enquiry not found');
      res.json({ ok: true });
    })
  );

  router.use('/settings', adminSettingsRouter());
  router.use('/projects', adminProjectsRouter());
  router.use('/uploads', adminUploadsRouter());
  router.use('/albums', adminAlbumsRouter());

  return router;
}
