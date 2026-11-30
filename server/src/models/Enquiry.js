import mongoose from 'mongoose';

export const ENQUIRY_STATUSES = ['new', 'contacted', 'quoted', 'won', 'lost'];
export const CHANNELS = ['website', 'indiamart', 'meta', 'whatsapp', 'other'];
export const JOB_TYPES = [
  'shop-racks',
  'display-counter',
  'glass-work',
  'window-grills',
  'steel-fabrication',
  'other',
  'staircase-railing',
  'glass-railing',
  'cylinder-trolley',
  'ss-table',
  'food-cart',
  'other-steel',
];
export const SHOP_TYPES = ['grocery', 'medical', 'garments', 'mobile-electronics', 'other'];

const enquirySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    phone: { type: String, required: true, trim: true, maxlength: 15 },
    shopType: { type: String, enum: [...SHOP_TYPES, ''], default: '' },
    jobType: { type: String, enum: [...JOB_TYPES, ''], default: '' },
    city: { type: String, trim: true, maxlength: 100, default: '' },
    size: { type: String, trim: true, maxlength: 40, default: '' },
    message: { type: String, trim: true, maxlength: 1000, default: '' },
    status: { type: String, enum: ENQUIRY_STATUSES, default: 'new', index: true },
    notes: { type: String, trim: true, maxlength: 4000, default: '' },
    utmSource: { type: String, maxlength: 200, default: '' },
    utmMedium: { type: String, maxlength: 200, default: '' },
    utmCampaign: { type: String, maxlength: 200, default: '' },
    utmContent: { type: String, maxlength: 200, default: '' },
    utmTerm: { type: String, maxlength: 200, default: '' },
    referrer: { type: String, maxlength: 500, default: '' },
    landingPath: { type: String, maxlength: 300, default: '' },
    channel: { type: String, enum: CHANNELS, default: 'website', index: true },
    ipHash: { type: String, default: '' },
    userAgent: { type: String, maxlength: 400, default: '' },
  },
  { timestamps: true }
);

enquirySchema.index({ createdAt: -1 });

export const Enquiry = mongoose.models.Enquiry || mongoose.model('Enquiry', enquirySchema);
