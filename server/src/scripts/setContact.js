/**
 * Sets contact fields in the site Settings document (same validation as Admin > Settings).
 *   npm run set:contact -w server -- --whatsapp=919812345678 --phone=9812345678
 * Allowed keys: phone, whatsapp (whatsappNumber), email, area, hours (workingHours),
 * instagram, facebook, indiamart (indiamartUrl), map (mapUrl).
 * Uses MONGODB_URI from server/.env (never printed).
 */
import { connectDb, disconnectDb } from '../db.js';
import { Setting } from '../models/Setting.js';
import { settingsSchema } from '../validation.js';

const ALIASES = {
  whatsapp: 'whatsappNumber',
  hours: 'workingHours',
  indiamart: 'indiamartUrl',
  map: 'mapUrl',
};

function parseArgs(argv) {
  const out = {};
  for (const arg of argv) {
    const m = /^--([a-zA-Z]+)=(.*)$/.exec(arg);
    if (!m) throw new Error(`Unknown argument "${arg}". Use --key=value.`);
    out[ALIASES[m[1]] || m[1]] = m[2];
  }
  return out;
}

async function main() {
  const input = parseArgs(process.argv.slice(2));
  if (!Object.keys(input).length) throw new Error('Nothing to set. Example: --whatsapp=919812345678 --phone=9812345678');
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ');
    throw new Error(msg);
  }
  await connectDb();
  await Setting.findOneAndUpdate({ key: 'site' }, { $set: parsed.data }, { upsert: true, new: true, runValidators: true });
  const saved = await Setting.getSingleton();
  for (const k of Object.keys(parsed.data)) console.log(`${k} = ${saved[k]}`);
}

main()
  .then(() => disconnectDb())
  .then(() => process.exit(0))
  .catch(async (err) => {
    console.error(`set:contact failed: ${err.message}`);
    await disconnectDb().catch(() => {});
    process.exit(1);
  });
