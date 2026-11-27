import mongoose from 'mongoose';

export const SETTING_FIELDS = [
  'phone',
  'whatsappNumber',
  'email',
  'area',
  'workingHours',
  'instagram',
  'facebook',
  'indiamartUrl',
  'mapUrl',
];

const settingSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'site', unique: true },
    phone: { type: String, default: '' },
    whatsappNumber: { type: String, default: '' }, // digits only, with country code, e.g. 9198xxxxxxxx
    email: { type: String, default: '' },
    area: { type: String, default: '' }, // area / address shown on the site
    workingHours: { type: String, default: '' },
    instagram: { type: String, default: '' },
    facebook: { type: String, default: '' },
    indiamartUrl: { type: String, default: '' },
    mapUrl: { type: String, default: '' },
  },
  { timestamps: true }
);

settingSchema.statics.getSingleton = async function getSingleton() {
  const doc = await this.findOne({ key: 'site' }).lean();
  const out = {};
  for (const f of SETTING_FIELDS) out[f] = doc?.[f] || '';
  return out;
};

export const Setting = mongoose.models.Setting || mongoose.model('Setting', settingSchema);
