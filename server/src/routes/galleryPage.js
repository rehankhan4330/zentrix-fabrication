import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';
import { CLIENT_DIST } from '../paths.js';
import { findPublicAlbum } from './gallery.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const absolute = (url) => (/^https?:\/\//.test(url) ? url : `${config.siteUrl}${url}`);

/** Same wording as client/src/pages/AlbumPage.jsx. */
export const albumTitle = (a) => `${a.name} photos | Zentrix Fabrication`;
export const albumDescription = (a) => a.description || `${a.count} ${a.count === 1 ? 'photo' : 'photos'} in the ${a.name} album by Zentrix Fabrication.`;

let template = null;

/**
 * One-domain deploy (SERVE_CLIENT=1): /gallery/:slug gets its title, description and the album
 * cover as og:image in the HTML itself, so WhatsApp / Facebook link previews show the album.
 * Unknown or hidden albums fall through to the normal SPA page.
 */
export async function galleryPageHtml(req, res, next) {
  try {
    const album = await findPublicAlbum(req.params.slug);
    if (!album) return next();
    template ??= await fs.readFile(path.join(CLIENT_DIST, 'index.html'), 'utf8');
    const url = `${config.siteUrl}/gallery/${album.slug}`;
    const title = esc(albumTitle(album));
    const desc = esc(albumDescription(album));
    const img = esc(absolute(album.cover.url));
    // data-rh: react-helmet replaces these with identical tags once the page runs (no duplicates).
    const tags = [
      `<meta property="og:type" content="website" data-rh="true" />`,
      `<meta property="og:title" content="${title}" data-rh="true" />`,
      `<meta property="og:description" content="${desc}" data-rh="true" />`,
      `<meta property="og:url" content="${esc(url)}" data-rh="true" />`,
      `<meta property="og:image" content="${img}" data-rh="true" />`,
      `<meta name="twitter:card" content="summary_large_image" data-rh="true" />`,
      `<meta name="twitter:image" content="${img}" data-rh="true" />`,
      `<meta name="twitter:title" content="${title}" data-rh="true" />`,
      `<meta name="twitter:description" content="${desc}" data-rh="true" />`,
      `<link rel="canonical" href="${esc(url)}" data-rh="true" />`,
    ].join('\n    ');
    const html = template
      .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
      .replace(/<meta\s+name="description"[^>]*>/, `<meta name="description" content="${desc}" data-rh="true" />`)
      // the home page's static Open Graph / Twitter / canonical tags are replaced by the album's own
      .replace(/<meta\s+(property="og:[^"]*"|name="twitter:[^"]*")[^>]*>\s*/g, '')
      .replace(/<link\s+rel="canonical"[^>]*>\s*/g, '')
      .replace('</head>', `    ${tags}\n  </head>`);
    res.set('Cache-Control', 'no-cache').type('html').send(html);
  } catch (err) {
    next(err);
  }
}
