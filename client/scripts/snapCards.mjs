/**
 * Renders static images of the real 3D models (no hand-made art):
 *   public/cards/<card id>.webp   "What we build" card images (640 x 400, transparent)
 *   public/hero/poster-wide.webp, poster-portrait.webp   hero viewer poster (first frame of the live viewer)
 *   public/og-image.jpg           1200 x 630 social sharing image
 *
 *   npm run cards:snap -w client
 *
 * Starts the Vite dev server, opens the development-only /snap.html page in headless Chrome
 * (puppeteer-core with the locally installed Chrome; set CHROME_PATH if it is elsewhere) and
 * converts the PNG snapshots with sharp. Re-run after changing a 3D model.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { createServer } from 'vite';
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { services } from '../src/content/site.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

/** Camera per card: rotation of the model and a closer framing for the wide card picture. */
const SHOTS = {
  rack: { rotY: -0.55, distScale: 1.08 },
  counter: { rotY: -0.6, distScale: 0.72 },
  glass: { rotY: -0.45, distScale: 0.82 },
  grill: { rotY: -0.35, distScale: 0.95 },
  railing: { rotY: -0.5, distScale: 0.98 },
  glassRailing: { rotY: -0.45, distScale: 0.78 },
  trolley: { rotY: -0.5, distScale: 0.72 },
  table: { rotY: -0.6, distScale: 0.78 },
  cart: { rotY: -0.55, distScale: 1.06 },
};

const cards = [
  ...services.items.map((s) => ({ id: s.id, model: s.model, shot: SHOTS[s.model] })),
  ...services.steel.map((s) => ({ id: s.id, model: 'steel', steel: s.steel, shot: SHOTS[s.steel] })),
];

const kb = (buf) => `${Math.round(buf.length / 1024)} KB`;

async function main() {
  const chrome = CHROME_CANDIDATES.find((p) => existsSync(p));
  if (!chrome) throw new Error('Chrome was not found. Set CHROME_PATH to the Chrome or Chromium executable.');

  const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 5199, strictPort: false } });
  await server.listen();
  const url = server.resolvedUrls.local[0].replace(/\/$/, '');
  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: 'new',
    // hardware GPU when available; Chrome falls back to software rendering otherwise
    args: ['--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-swiftshader', '--no-first-run'],
  });
  try {
    const [page] = await browser.pages();
    await page.setViewport({ width: 1400, height: 1000, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => console.error('[page]', e.message));
    await page.goto(`${url}/snap.html`, { waitUntil: 'networkidle0', timeout: 120000 });
    await page.waitForFunction(() => window.__snapReady === true, { timeout: 120000 });
    const snap = async (opts) => {
      const dataUrl = await page.evaluate((o) => window.__snap(o), opts);
      return Buffer.from(dataUrl.split(',')[1], 'base64');
    };

    // 1. card images
    await fs.mkdir(path.join(PUBLIC, 'cards'), { recursive: true });
    for (const c of cards) {
      const png = await snap({ model: c.model, steel: c.steel, w: 640, h: 400, scale: 2, ...c.shot });
      const webp = await sharp(png).resize(640, 400).webp({ quality: 80, alphaQuality: 90, effort: 6 }).toBuffer();
      await fs.writeFile(path.join(PUBLIC, 'cards', `${c.id}.webp`), webp);
      console.log(`cards/${c.id}.webp  ${kb(webp)}`);
    }

    // 2. hero poster: the live viewer's first frame (same framing), wide and phone-portrait (4:5)
    await fs.mkdir(path.join(PUBLIC, 'hero'), { recursive: true });
    // rendered at 2x, stored at 1.5x of the CSS size (sharp enough on phones, small on slow networks)
    for (const [name, w, h] of [
      ['poster-wide', 600, 375],
      ['poster-portrait', 360, 450],
    ]) {
      const png = await snap({ model: 'rack', w, h, scale: 2 });
      const webp = await sharp(png)
        .resize(Math.round(w * 1.5), Math.round(h * 1.5))
        .webp({ quality: 72, alphaQuality: 85, effort: 6 })
        .toBuffer();
      await fs.writeFile(path.join(PUBLIC, 'hero', `${name}.webp`), webp);
      console.log(`hero/${name}.webp  ${kb(webp)}`);
    }

    // 3. social sharing image (1200 x 630, solid background, brand text + two models)
    const rack = await snap({ model: 'rack', w: 380, h: 560, scale: 1, rotY: -0.55, distScale: 0.62 });
    const cart = await snap({ model: 'steel', steel: 'cart', w: 400, h: 380, scale: 1, rotY: -0.6, distScale: 0.95 });
    const text = Buffer.from(
      `<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
        <rect x="64" y="96" width="72" height="8" fill="#ff6a1f"/>
        <text x="64" y="186" font-family="Arial Narrow, Arial, sans-serif" font-weight="700" font-size="68" fill="#1b2430">ZENTRIX</text>
        <text x="64" y="250" font-family="Arial Narrow, Arial, sans-serif" font-weight="700" font-size="40" fill="#e8590c">FABRICATION</text>
        <text x="64" y="340" font-family="Arial, sans-serif" font-size="30" fill="#1b2430">Shop racks, counters, glass work</text>
        <text x="64" y="384" font-family="Arial, sans-serif" font-size="30" fill="#1b2430">and stainless steel fabrication</text>
        <text x="64" y="470" font-family="Arial, sans-serif" font-size="24" fill="#566372">Mumbai · Thane · Bhiwandi · Kalyan</text>
      </svg>`
    );
    const og = await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#eef1f4' } })
      .composite([
        { input: text, left: 0, top: 0 },
        { input: rack, left: 560, top: 40 },
        { input: cart, left: 790, top: 240 },
      ])
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
    await fs.writeFile(path.join(PUBLIC, 'og-image.jpg'), og);
    console.log(`og-image.jpg  ${kb(og)}`);
  } finally {
    await browser.close();
    await server.close();
  }
}

main().catch((err) => {
  console.error(`cards:snap failed: ${err.message}`);
  process.exit(1);
});
