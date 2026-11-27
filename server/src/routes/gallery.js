import { Router } from 'express';
import mongoose from 'mongoose';
import { Album, AlbumItem, MAX_ALBUM_ITEMS, uniqueSlug } from '../models/Album.js';
import { Project } from '../models/Project.js';
import { validate } from '../middleware/validate.js';
import { ah, HttpError } from '../middleware/errors.js';
import { config } from '../config.js';
import {
  albumSchema,
  albumUpdateSchema,
  albumItemsAddSchema,
  albumItemUpdateSchema,
  albumItemsBulkSchema,
  galleryPageQuerySchema,
  idListSchema,
} from '../validation.js';
import { prepareStoredImages, removeUpload } from '../services/images.js';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const FULL = `This album is full (${MAX_ALBUM_ITEMS} photos).`;

function checkId(id) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid id');
}

/** Public shape of an item. type lets the client render photos now and videos later. */
export const publicItem = (it) =>
  it && { _id: it._id, type: it.type || 'photo', url: it.url, thumbUrl: it.thumbUrl || it.url, caption: it.caption || '', width: it.width, height: it.height };

/** Photo count + automatic cover (first photo) per album, and the chosen cover items. */
async function albumStats(albums) {
  const ids = albums.map((a) => a._id);
  const rows = await AlbumItem.aggregate([
    { $match: { album: { $in: ids }, type: 'photo' } },
    { $sort: { sortOrder: 1, _id: 1 } },
    { $group: { _id: '$album', count: { $sum: 1 }, first: { $first: '$$ROOT' } } },
  ]);
  const stats = new Map(rows.map((r) => [String(r._id), r]));
  const chosen = albums.map((a) => a.coverItem).filter(Boolean);
  const covers = chosen.length ? await AlbumItem.find({ _id: { $in: chosen }, type: 'photo' }).lean() : [];
  const coverById = new Map(covers.map((c) => [String(c._id), c]));
  return (a) => {
    const s = stats.get(String(a._id));
    const chosenCover = a.coverItem && coverById.get(String(a.coverItem));
    const cover = chosenCover && String(chosenCover.album) === String(a._id) ? chosenCover : s?.first;
    return { count: s?.count || 0, cover: cover || null };
  };
}

const publicAlbum = (a, st) => ({
  _id: a._id,
  name: a.name,
  slug: a.slug,
  description: a.description,
  category: a.category,
  count: st.count,
  cover: publicItem(st.cover),
  updatedAt: a.updatedAt,
});

/** Published albums that have at least one photo, in admin order. */
export async function listPublicAlbums() {
  const albums = await Album.find({ published: true }).sort({ sortOrder: 1, createdAt: 1 }).lean();
  const statOf = await albumStats(albums);
  return albums.map((a) => publicAlbum(a, statOf(a))).filter((a) => a.count > 0);
}

/** One public album by slug (null when unpublished, empty or unknown). */
export async function findPublicAlbum(slug) {
  if (!SLUG_RE.test(slug || '')) return null;
  const album = await Album.findOne({ slug, published: true }).lean();
  if (!album) return null;
  const st = (await albumStats([album]))(album);
  return st.count ? publicAlbum(album, st) : null;
}

const escXml = (s) => String(s).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]);

/** GET /api/gallery, /api/gallery/sitemap.xml, /api/gallery/:slug */
export function publicGalleryRouter() {
  const router = Router();

  router.get(
    '/',
    ah(async (_req, res) => {
      res.set('Cache-Control', 'no-cache');
      res.json({ items: await listPublicAlbums() });
    })
  );

  router.get(
    '/sitemap.xml',
    ah(async (_req, res) => {
      const base = config.siteUrl;
      const urls = (await listPublicAlbums())
        .map((a) => `  <url><loc>${escXml(`${base}/gallery/${a.slug}`)}</loc><lastmod>${new Date(a.updatedAt).toISOString().slice(0, 10)}</lastmod><priority>0.7</priority></url>`)
        .join('\n');
      res.type('application/xml').set('Cache-Control', 'public, max-age=3600');
      res.send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
    })
  );

  router.get(
    '/:slug',
    validate(galleryPageQuerySchema, 'query'),
    ah(async (req, res) => {
      const album = await findPublicAlbum(req.params.slug);
      if (!album) throw new HttpError(404, 'Album not found');
      const { page, limit } = req.valid.query;
      const items = await AlbumItem.find({ album: album._id, type: 'photo' })
        .sort({ sortOrder: 1, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean();
      res.set('Cache-Control', 'no-cache');
      res.json({ album, items: items.map(publicItem), total: album.count, page, limit, pages: Math.max(1, Math.ceil(album.count / limit)) });
    })
  );

  return router;
}

async function getAlbum(id) {
  checkId(id);
  const album = await Album.findById(id);
  if (!album) throw new HttpError(404, 'Album not found');
  return album;
}

async function removeItems(items) {
  for (const it of items) await removeUpload(it);
}

/** A photo file may belong to one album item only (deleting it would otherwise break the other one). */
async function assertUnused(urls) {
  const inAlbum = await AlbumItem.exists({ $or: [{ url: { $in: urls } }, { thumbUrl: { $in: urls } }] });
  const inProject = await Project.exists({ $or: [{ 'images.url': { $in: urls } }, { imageUrl: { $in: urls } }] });
  if (inAlbum || inProject) throw new HttpError(409, 'This photo is already used in another album or project. Please upload it again.');
}

/** Admin CRUD: /api/admin/albums (auth applied by the admin router). */
export function adminAlbumsRouter() {
  const router = Router();

  router.get(
    '/',
    ah(async (_req, res) => {
      const albums = await Album.find().sort({ sortOrder: 1, createdAt: 1 }).lean();
      const statOf = await albumStats(albums);
      res.json({
        items: albums.map((a) => {
          const st = statOf(a);
          return { ...a, count: st.count, cover: publicItem(st.cover), autoCover: !a.coverItem };
        }),
        maxItems: MAX_ALBUM_ITEMS,
      });
    })
  );

  router.post(
    '/',
    validate(albumSchema),
    ah(async (req, res) => {
      const d = req.valid.body;
      const last = await Album.findOne().sort({ sortOrder: -1 }).select('sortOrder').lean();
      const album = await Album.create({
        name: d.name,
        slug: await uniqueSlug(d.name),
        description: d.description,
        category: d.category,
        published: d.published ?? false,
        sortOrder: last ? last.sortOrder + 1 : 0,
      });
      res.status(201).json(album.toObject());
    })
  );

  router.patch(
    '/reorder',
    validate(idListSchema),
    ah(async (req, res) => {
      await Album.bulkWrite(req.valid.body.ids.map((id, i) => ({ updateOne: { filter: { _id: id }, update: { $set: { sortOrder: i } } } })));
      res.json({ ok: true });
    })
  );

  router.get(
    '/:id',
    ah(async (req, res) => {
      const album = (await getAlbum(req.params.id)).toObject();
      const items = await AlbumItem.find({ album: album._id }).sort({ sortOrder: 1, _id: 1 }).lean();
      const st = (await albumStats([album]))(album);
      res.json({ album: { ...album, count: st.count, cover: publicItem(st.cover), autoCover: !album.coverItem }, items, maxItems: MAX_ALBUM_ITEMS });
    })
  );

  router.put(
    '/:id',
    validate(albumUpdateSchema),
    ah(async (req, res) => {
      const album = await getAlbum(req.params.id);
      const d = req.valid.body;
      for (const k of ['name', 'description', 'category', 'published']) if (d[k] !== undefined) album[k] = d[k];
      if (d.coverItemId !== undefined) {
        if (d.coverItemId === null) album.coverItem = null;
        else {
          const it = await AlbumItem.exists({ _id: d.coverItemId, album: album._id, type: 'photo' });
          if (!it) throw new HttpError(400, 'The cover must be a photo of this album');
          album.coverItem = d.coverItemId;
        }
      }
      await album.save();
      res.json(album.toObject());
    })
  );

  router.delete(
    '/:id',
    ah(async (req, res) => {
      const album = await getAlbum(req.params.id);
      const items = await AlbumItem.find({ album: album._id }).lean();
      await AlbumItem.deleteMany({ album: album._id });
      await album.deleteOne();
      await removeItems(items);
      res.json({ ok: true, deletedPhotos: items.length });
    })
  );

  // ---------- items ----------
  router.post(
    '/:id/items',
    validate(albumItemsAddSchema),
    ah(async (req, res) => {
      const album = await getAlbum(req.params.id);
      const list = req.valid.body.items;
      const count = await AlbumItem.countDocuments({ album: album._id });
      if (count + list.length > MAX_ALBUM_ITEMS) throw new HttpError(400, FULL);
      await prepareStoredImages(list);
      await assertUnused(list.flatMap((i) => [i.url, i.thumbUrl].filter(Boolean)));
      const last = await AlbumItem.findOne({ album: album._id }).sort({ sortOrder: -1 }).select('sortOrder').lean();
      const start = last ? last.sortOrder + 1 : 0;
      const docs = await AlbumItem.insertMany(list.map((it, i) => ({ ...it, album: album._id, type: 'photo', sortOrder: start + i })));
      res.status(201).json({ items: docs.map((d) => d.toObject()) });
    })
  );

  router.patch(
    '/:id/items/reorder',
    validate(idListSchema),
    ah(async (req, res) => {
      const album = await getAlbum(req.params.id);
      await AlbumItem.bulkWrite(
        req.valid.body.ids.map((id, i) => ({ updateOne: { filter: { _id: id, album: album._id }, update: { $set: { sortOrder: i } } } }))
      );
      res.json({ ok: true });
    })
  );

  router.put(
    '/:id/items/:itemId',
    validate(albumItemUpdateSchema),
    ah(async (req, res) => {
      checkId(req.params.itemId);
      const album = await getAlbum(req.params.id);
      const it = await AlbumItem.findOneAndUpdate(
        { _id: req.params.itemId, album: album._id },
        { $set: { caption: req.valid.body.caption } },
        { new: true, runValidators: true }
      ).lean();
      if (!it) throw new HttpError(404, 'Photo not found');
      res.json(it);
    })
  );

  router.delete(
    '/:id/items/:itemId',
    ah(async (req, res) => {
      checkId(req.params.itemId);
      const album = await getAlbum(req.params.id);
      const it = await AlbumItem.findOneAndDelete({ _id: req.params.itemId, album: album._id }).lean();
      if (!it) throw new HttpError(404, 'Photo not found');
      if (String(album.coverItem) === String(it._id)) {
        album.coverItem = null;
        await album.save();
      }
      await removeUpload(it);
      res.json({ ok: true });
    })
  );

  /** Bulk delete (files removed from storage) or move to another album. */
  router.post(
    '/:id/items/bulk',
    validate(albumItemsBulkSchema),
    ah(async (req, res) => {
      const album = await getAlbum(req.params.id);
      const { action, ids, targetAlbumId } = req.valid.body;
      const items = await AlbumItem.find({ _id: { $in: ids }, album: album._id }).sort({ sortOrder: 1, _id: 1 }).lean();
      const touchesCover = album.coverItem && items.some((it) => String(it._id) === String(album.coverItem));

      if (action === 'delete') {
        await AlbumItem.deleteMany({ _id: { $in: items.map((it) => it._id) } });
        await removeItems(items);
      } else {
        if (targetAlbumId === String(album._id)) throw new HttpError(400, 'Choose a different album');
        const target = await getAlbum(targetAlbumId);
        const inTarget = await AlbumItem.countDocuments({ album: target._id });
        if (inTarget + items.length > MAX_ALBUM_ITEMS) {
          throw new HttpError(400, `"${target.name}" has room for ${Math.max(0, MAX_ALBUM_ITEMS - inTarget)} more photos.`);
        }
        const last = await AlbumItem.findOne({ album: target._id }).sort({ sortOrder: -1 }).select('sortOrder').lean();
        const start = last ? last.sortOrder + 1 : 0;
        await AlbumItem.bulkWrite(
          items.map((it, i) => ({ updateOne: { filter: { _id: it._id }, update: { $set: { album: target._id, sortOrder: start + i } } } }))
        );
      }
      if (touchesCover) {
        album.coverItem = null;
        await album.save();
      }
      res.json({ ok: true, [action === 'delete' ? 'deleted' : 'moved']: items.length });
    })
  );

  return router;
}
