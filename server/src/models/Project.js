import mongoose from 'mongoose';

/** One photo of a project. Files live in UPLOAD_DIR: <id>.webp (max 2000 px) + <id>-thumb.webp (600 px wide). */
const imageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    thumbUrl: { type: String, default: '' },
    alt: { type: String, trim: true, maxlength: 150, default: '' },
    width: { type: Number },
    height: { type: Number },
  },
  { _id: false }
);

const projectSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, trim: true, maxlength: 60, default: '' },
    description: { type: String, trim: true, maxlength: 600, default: '' },
    // Ordered photos. The first one is the cover.
    images: { type: [imageSchema], default: [] },
    // Legacy single image (projects saved before multi-photo support). Kept in sync with the cover.
    imageUrl: { type: String, default: '' },
    order: { type: Number, default: 0, index: true },
    published: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// Migrate-on-save: an old single-image project becomes images[0]; imageUrl always mirrors the cover.
projectSchema.pre('validate', function syncCover() {
  if (!this.images?.length && this.imageUrl) this.images = [{ url: this.imageUrl, thumbUrl: this.imageUrl }];
  this.imageUrl = this.images[0]?.url || '';
});

/** Migrate-on-read for lean documents: always returns a project with a non-legacy images array. */
export function withImages(p) {
  if (!p) return p;
  const list = p.images?.length ? p.images : p.imageUrl ? [{ url: p.imageUrl }] : [];
  return { ...p, images: list.map((img) => ({ ...img, thumbUrl: img.thumbUrl || img.url, alt: img.alt || '' })) };
}

/** Placeholder titles created by "Bulk add projects". These projects cannot be published until renamed. */
export const PLACEHOLDER_TITLE = /^untitled project \d+$/i;

export const Project = mongoose.models.Project || mongoose.model('Project', projectSchema);
