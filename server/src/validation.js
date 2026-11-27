import { z } from 'zod';
import { CHANNELS, ENQUIRY_STATUSES, JOB_TYPES, SHOP_TYPES } from './models/Enquiry.js';
import { isStoredImageUrl } from './services/imageUrls.js';

/** Normalises Indian mobile numbers: accepts +91 / 91 / 0 prefixes, spaces and dashes. */
export function normalizeIndianMobile(raw) {
  let d = String(raw || '').replace(/[\s\-().]/g, '');
  if (d.startsWith('+91')) d = d.slice(3);
  else if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

const str = (max) => z.string().trim().max(max);
const optStr = (max) => z.string().trim().max(max).optional().default('');

const sizeNum = z
  .union([z.number(), z.string().trim()])
  .optional()
  .transform((v, ctx) => {
    if (v === undefined || v === '') return null;
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0 || n > 500) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Size must be a number of feet between 1 and 500' });
      return z.NEVER;
    }
    return Math.round(n * 10) / 10;
  });

export const enquirySchema = z
  .object({
    name: str(80).min(2, 'Please enter your name'),
    phone: z
      .string()
      .trim()
      .max(20)
      .transform((v, ctx) => {
        const n = normalizeIndianMobile(v);
        if (!n) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a valid 10-digit Indian mobile number' });
          return z.NEVER;
        }
        return n;
      }),
    shopType: z.enum([...SHOP_TYPES, '']).optional().default(''),
    jobType: z.enum([...JOB_TYPES, '']).optional().default(''),
    city: optStr(100),
    sizeLength: sizeNum,
    sizeWidth: sizeNum,
    message: optStr(1000),
    website: z.string().optional().default(''), // honeypot
    utmSource: optStr(200),
    utmMedium: optStr(200),
    utmCampaign: optStr(200),
    utmContent: optStr(200),
    utmTerm: optStr(200),
    referrer: optStr(500),
    landingPath: optStr(300),
    channel: z.enum(CHANNELS).optional().default('website'),
  })
  .strip();

export const enquiryUpdateSchema = z
  .object({
    status: z.enum(ENQUIRY_STATUSES).optional(),
    notes: z.string().trim().max(4000).optional(),
  })
  .strict()
  .refine((o) => o.status !== undefined || o.notes !== undefined, { message: 'Nothing to update' });

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(200),
    password: z.string().min(1).max(200),
  })
  .strict();

const urlOrEmpty = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === '' || /^https?:\/\/[^\s]+$/i.test(v), 'Must be a full link starting with https://');

export const settingsSchema = z
  .object({
    phone: z
      .string()
      .trim()
      .max(20)
      .refine((v) => v === '' || /^\+?[\d\s-]{8,18}$/.test(v), 'Enter a valid phone number'),
    whatsappNumber: z
      .string()
      .trim()
      .transform((v) => v.replace(/[\s+\-]/g, ''))
      .refine((v) => v === '' || /^\d{11,15}$/.test(v), 'Digits with country code, e.g. 919812345678'),
    email: z
      .string()
      .trim()
      .max(200)
      .refine((v) => v === '' || z.string().email().safeParse(v).success, 'Enter a valid e-mail'),
    area: str(300),
    workingHours: str(200),
    instagram: urlOrEmpty,
    facebook: urlOrEmpty,
    indiamartUrl: urlOrEmpty,
    mapUrl: urlOrEmpty,
  })
  .partial()
  .strict();

export const MAX_PROJECT_IMAGES = 10;
// Only photos this server stored: /uploads/<id>.webp or our Cloudinary folder. publicIds are derived server-side.
const storedImageUrl = z.string().max(300).refine(isStoredImageUrl, 'Invalid image');

const projectImage = z
  .object({
    url: storedImageUrl,
    thumbUrl: storedImageUrl.or(z.literal('')).optional().default(''),
    alt: optStr(150),
    width: z.number().int().min(1).max(20000).optional(),
    height: z.number().int().min(1).max(20000).optional(),
  })
  .strip();

export const projectSchema = z
  .object({
    title: str(120).min(2, 'Title is required'),
    category: optStr(60),
    description: optStr(600),
    order: z.coerce.number().int().min(0).max(100000).optional(),
    published: z
      .union([z.boolean(), z.enum(['true', 'false'])])
      .optional()
      .transform((v) => (v === undefined ? undefined : v === true || v === 'true')),
    images: z
      .array(projectImage)
      .min(1, 'Add at least one photo')
      .max(MAX_PROJECT_IMAGES, `Up to ${MAX_PROJECT_IMAGES} photos per project`)
      .refine((list) => new Set(list.map((i) => i.url)).size === list.length, 'The same photo is added twice'),
  })
  .strip();

export const projectBulkSchema = z
  .object({
    action: z.enum(['publish', 'unpublish', 'delete']),
    ids: z.array(z.string().regex(/^[a-f0-9]{24}$/)).min(1).max(500),
  })
  .strict();

export const uploadRemoveSchema = z.object({ url: storedImageUrl }).strict();

// ---------- Gallery albums ----------
const objectId = z.string().regex(/^[a-f0-9]{24}$/, 'Invalid id');
const boolish = z
  .union([z.boolean(), z.enum(['true', 'false'])])
  .optional()
  .transform((v) => (v === undefined ? undefined : v === true || v === 'true'));

export const albumSchema = z
  .object({
    name: str(80).min(2, 'Album name is required'),
    description: optStr(600),
    category: optStr(60),
    published: boolish,
  })
  .strip();

export const albumUpdateSchema = z
  .object({
    name: str(80).min(2, 'Album name is required').optional(),
    description: str(600).optional(),
    category: str(60).optional(),
    published: boolish,
    // null = automatic cover (first photo)
    coverItemId: objectId.nullable().optional(),
  })
  .strip();

export const albumItemsAddSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            url: storedImageUrl,
            thumbUrl: storedImageUrl.or(z.literal('')).optional().default(''),
            caption: optStr(200),
            width: z.number().int().min(1).max(20000).optional(),
            height: z.number().int().min(1).max(20000).optional(),
          })
          .strip()
      )
      .min(1)
      .max(50, 'Up to 50 photos at a time'),
  })
  .strip();

export const albumItemUpdateSchema = z.object({ caption: str(200) }).strict();

export const idListSchema = z.object({ ids: z.array(objectId).min(1).max(500) }).strict();

export const albumItemsBulkSchema = z
  .object({
    action: z.enum(['delete', 'move']),
    ids: z.array(objectId).min(1).max(300),
    targetAlbumId: objectId.optional(),
  })
  .strict()
  .refine((d) => d.action !== 'move' || d.targetAlbumId, { message: 'Choose the album to move the photos to', path: ['targetAlbumId'] });

export const galleryPageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(60),
});

export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  status: z.enum(ENQUIRY_STATUSES).optional(),
  channel: z.enum(CHANNELS).optional(),
  jobType: z.enum(JOB_TYPES).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  q: z.string().trim().max(100).optional(),
});
