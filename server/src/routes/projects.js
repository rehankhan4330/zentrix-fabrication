import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Project, withImages, PLACEHOLDER_TITLE } from '../models/Project.js';
import { validate } from '../middleware/validate.js';
import { ah, HttpError } from '../middleware/errors.js';
import { projectSchema, projectBulkSchema, uploadRemoveSchema } from '../validation.js';
import { AlbumItem } from '../models/Album.js';
import { imageUpload, saveUpload, removeUpload, prepareStoredImages as prepareImages } from '../services/images.js';
import { cloudinaryPublicId } from '../services/imageUrls.js';

function checkId(id) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid id');
}

/** Public shape of a photo (no storage ids). */
const publicImage = ({ url, thumbUrl, alt, width, height }) => ({ url, thumbUrl, alt, width, height });

function assertPublishable(title, published) {
  if (published && PLACEHOLDER_TITLE.test(title)) {
    throw new HttpError(400, 'Give this project a real title before publishing.', {
      title: 'Replace the placeholder title before publishing',
    });
  }
}

const removeAllImages = async (doc) => {
  for (const img of withImages(doc.toObject ? doc.toObject() : doc).images) await removeUpload(img);
};

/** GET /api/projects - published projects only. */
export function publicProjectsRouter() {
  const router = Router();
  router.get(
    '/',
    ah(async (_req, res) => {
      const docs = await Project.find({ published: true })
        .sort({ order: 1, createdAt: -1 })
        .select('title category description images imageUrl order')
        .lean();
      const items = docs.map((p) => {
        const { _id, title, category, description, images } = withImages(p);
        return { _id, title, category, description, images: images.map(publicImage), imageUrl: images[0]?.url || '' };
      });
      res.set('Cache-Control', 'no-cache');
      res.json({ items });
    })
  );
  return router;
}

/**
 * POST /api/admin/uploads (one photo per request; optional text field folder=gallery for album photos)
 * and DELETE /api/admin/uploads (discard a photo that no project or album uses).
 */
export function adminUploadsRouter() {
  const router = Router();

  router.post(
    '/',
    imageUpload,
    ah(async (req, res) => {
      const folder = req.body?.folder === 'gallery' ? 'gallery' : 'projects';
      res.status(201).json(await saveUpload(req.file, folder));
    })
  );

  router.delete(
    '/',
    validate(uploadRemoveSchema),
    ah(async (req, res) => {
      const { url } = req.valid.body;
      const pid = cloudinaryPublicId(url);
      const base = pid?.replace(/-thumb$/, '');
      const uses = [{ 'images.url': url }, { 'images.thumbUrl': url }, { imageUrl: url }];
      if (base) uses.push({ 'images.publicId': base }, { 'images.thumbPublicId': `${base}-thumb` });
      const itemUses = [{ url }, { thumbUrl: url }];
      if (base) itemUses.push({ publicId: base });
      const used = (await Project.exists({ $or: uses })) || (await AlbumItem.exists({ $or: itemUses }));
      if (used) throw new HttpError(409, 'This photo belongs to a saved project or album. Remove it there instead.');
      if (base) {
        await removeUpload({ publicId: base, thumbPublicId: `${base}-thumb` });
      } else {
        const thumbUrl = url.endsWith('-thumb.webp') ? url : url.replace(/\.webp$/, '-thumb.webp');
        await removeUpload({ url, thumbUrl });
      }
      res.json({ ok: true });
    })
  );

  return router;
}

/** CRUD /api/admin/projects (auth applied by the admin router). Bodies are JSON; photos are uploaded first. */
export function adminProjectsRouter() {
  const router = Router();

  router.get(
    '/',
    ah(async (_req, res) => {
      const items = await Project.find().sort({ order: 1, createdAt: -1 }).lean();
      res.json({ items: items.map(withImages) });
    })
  );

  router.post(
    '/',
    validate(projectSchema),
    ah(async (req, res) => {
      const d = req.valid.body;
      const published = d.published ?? true;
      assertPublishable(d.title, published);
      await prepareImages(d.images);
      const last = await Project.findOne().sort({ order: -1 }).select('order').lean();
      const doc = await Project.create({
        title: d.title,
        category: d.category,
        description: d.description,
        order: d.order ?? (last ? last.order + 1 : 0),
        published,
        images: d.images,
      });
      res.status(201).json(withImages(doc.toObject()));
    })
  );

  router.patch(
    '/reorder',
    validate(z.object({ ids: z.array(z.string().regex(/^[a-f0-9]{24}$/)).min(1).max(500) }).strict()),
    ah(async (req, res) => {
      const ops = req.valid.body.ids.map((id, i) => ({ updateOne: { filter: { _id: id }, update: { $set: { order: i } } } }));
      await Project.bulkWrite(ops);
      res.json({ ok: true });
    })
  );

  /** Bulk publish / unpublish / delete. Placeholder-titled drafts are skipped when publishing. */
  router.post(
    '/bulk',
    validate(projectBulkSchema),
    ah(async (req, res) => {
      const { action, ids } = req.valid.body;
      if (action === 'delete') {
        const docs = await Project.find({ _id: { $in: ids } }).lean();
        await Project.deleteMany({ _id: { $in: docs.map((d) => d._id) } });
        for (const d of docs) await removeAllImages(d);
        return res.json({ ok: true, deleted: docs.length });
      }
      if (action === 'unpublish') {
        const r = await Project.updateMany({ _id: { $in: ids }, published: true }, { $set: { published: false } });
        return res.json({ ok: true, updated: r.modifiedCount, skipped: 0 });
      }
      const docs = await Project.find({ _id: { $in: ids } }).select('title').lean();
      const ok = docs.filter((d) => !PLACEHOLDER_TITLE.test(d.title)).map((d) => d._id);
      const r = await Project.updateMany({ _id: { $in: ok }, published: false }, { $set: { published: true } });
      res.json({ ok: true, updated: r.modifiedCount, skipped: docs.length - ok.length });
    })
  );

  router.put(
    '/:id',
    validate(projectSchema.partial()),
    ah(async (req, res) => {
      checkId(req.params.id);
      const doc = await Project.findById(req.params.id);
      if (!doc) throw new HttpError(404, 'Project not found');
      const d = req.valid.body;
      for (const k of ['title', 'category', 'description', 'order', 'published']) {
        if (d[k] !== undefined && d[k] !== null) doc[k] = d[k];
      }
      let dropped = [];
      if (d.images) {
        await prepareImages(d.images);
        const keep = new Set(d.images.flatMap((i) => [i.url, i.thumbUrl]));
        dropped = withImages(doc.toObject()).images.filter((i) => !keep.has(i.url));
        doc.images = d.images;
      }
      assertPublishable(doc.title, doc.published);
      await doc.save();
      for (const img of dropped) await removeUpload(img);
      res.json(withImages(doc.toObject()));
    })
  );

  router.delete(
    '/:id',
    ah(async (req, res) => {
      checkId(req.params.id);
      const doc = await Project.findByIdAndDelete(req.params.id);
      if (!doc) throw new HttpError(404, 'Project not found');
      await removeAllImages(doc);
      res.json({ ok: true });
    })
  );

  return router;
}
