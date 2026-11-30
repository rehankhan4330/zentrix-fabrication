import mongoose from 'mongoose';

/**
 * Gallery albums ("folders" of photos). Items live in their own collection (up to 300 per album)
 * so they can be paginated, reordered and moved between albums cheaply.
 *
 * Item types: only "photo" is used today. "video" is reserved for reels later: the type field,
 * the public shape and the UI already switch on it, but there is no video upload yet.
 */
export const ITEM_TYPES = ['photo', 'video'];
export const MAX_ALBUM_ITEMS = 300;
export const DEFAULT_ALBUMS = ['Racks', 'Counters', 'Glass Work', 'Window Grills'];

const albumSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 90, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
    description: { type: String, trim: true, maxlength: 600, default: '' },
    category: { type: String, trim: true, maxlength: 60, default: '' },
    // Cover photo. null = automatic (first photo in the album order).
    coverItem: { type: mongoose.Schema.Types.ObjectId, ref: 'AlbumItem', default: null },
    published: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0, index: true },
  },
  { timestamps: true }
);

const albumItemSchema = new mongoose.Schema(
  {
    album: { type: mongoose.Schema.Types.ObjectId, ref: 'Album', required: true },
    type: { type: String, enum: ITEM_TYPES, default: 'photo' },
    // Storage: Cloudinary (https url + publicId zentrix/gallery/<id>[-thumb]) or local disk
    // (/uploads/<id>.webp; the file name is the storage id, no publicId).
    url: { type: String, required: true },
    thumbUrl: { type: String, default: '' },
    publicId: { type: String },
    thumbPublicId: { type: String },
    caption: { type: String, trim: true, maxlength: 200, default: '' },
    width: { type: Number },
    height: { type: Number },
    sortOrder: { type: Number, default: 0 },
    // Set only by seed scripts (content hash of the source file) so a re-run never adds the same photo twice.
    sourceKey: { type: String },
  },
  { timestamps: true }
);
albumItemSchema.index({ album: 1, sortOrder: 1 });
albumItemSchema.index({ sourceKey: 1 }, { sparse: true });

export const Album = mongoose.models.Album || mongoose.model('Album', albumSchema);
export const AlbumItem = mongoose.models.AlbumItem || mongoose.model('AlbumItem', albumItemSchema);

/** "Glass Work" -> "glass-work". */
export function slugify(name) {
  return (
    String(name || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'album'
  );
}

/** Unique slug: racks, racks-2, racks-3 ... */
export async function uniqueSlug(name, exceptId) {
  const base = slugify(name);
  for (let n = 1; n < 1000; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    const clash = await Album.exists(exceptId ? { slug, _id: { $ne: exceptId } } : { slug });
    if (!clash) return slug;
  }
  throw new Error('Could not create a unique album address');
}

/** First run: creates the default albums (unpublished, empty) when there are no albums at all. */
export async function ensureDefaultAlbums() {
  if ((await Album.estimatedDocumentCount()) > 0) return 0;
  const docs = DEFAULT_ALBUMS.map((name, i) => ({ name, slug: slugify(name), published: false, sortOrder: i }));
  await Album.insertMany(docs, { ordered: false }).catch((err) => {
    if (err?.code !== 11000) throw err; // another instance seeded at the same time
  });
  return docs.length;
}
