import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { brand } from './src/content/site.js';

const PUBLIC_ROUTES = [
  '/',
  '/lp/shop-racks',
  '/lp/display-counters',
  '/lp/glass-work',
  '/lp/medical-store-racks',
  '/lp/kirana-racks',
  '/lp/mobile-shop-counters',
  '/lp/garment-shop-racks',
];

/**
 * Writes sitemap.xml and robots.txt into dist using VITE_SITE_URL (placeholder if empty).
 * Gallery album pages are dynamic: robots.txt also points to the API's /api/gallery/sitemap.xml.
 */
function seoFiles(siteUrl, apiUrl) {
  const base = (siteUrl || 'https://YOUR-DOMAIN.example').replace(/\/$/, '');
  const apiBase = (apiUrl || base).replace(/\/$/, '');
  return {
    name: 'zentrix-seo-files',
    apply: 'build',
    generateBundle() {
      const today = new Date().toISOString().slice(0, 10);
      const urls = PUBLIC_ROUTES.map(
        (p) => `  <url><loc>${base}${p}</loc><lastmod>${today}</lastmod><priority>${p === '/' ? '1.0' : '0.8'}</priority></url>`
      ).join('\n');
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
      });
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: `User-agent: *\nAllow: /\nDisallow: /admin\n\nSitemap: ${base}/sitemap.xml\nSitemap: ${apiBase}/api/gallery/sitemap.xml\n`,
      });
    },
  };
}

/**
 * Static og:image / twitter:image in index.html (crawlers of WhatsApp / Facebook do not run JS).
 * Absolute URL when VITE_SITE_URL is set, otherwise the site-relative path.
 * data-rh: react-helmet replaces these in the browser with the page's own tags (no duplicates).
 */
function socialImage(siteUrl) {
  const img = `${(siteUrl || '').replace(/\/$/, '')}${brand.logo}`;
  return {
    name: 'zentrix-social-image',
    transformIndexHtml() {
      return [
        { tag: 'meta', attrs: { property: 'og:image', content: img, 'data-rh': 'true' }, injectTo: 'head' },
        { tag: 'meta', attrs: { name: 'twitter:image', content: img, 'data-rh': 'true' }, injectTo: 'head' },
      ];
    },
  };
}

/**
 * Preloads the one heading font (Big Shoulders Display 900, used by the hero headline) so it is
 * ready before React renders the hero: no font-swap layout shift. Other fonts load normally (swap).
 */
function preloadHeadingFont() {
  return {
    name: 'zentrix-preload-heading-font',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const file = Object.keys(ctx.bundle || {}).find((f) => /big-shoulders-display-latin-900-normal[^/]*\.woff2$/.test(f));
        if (!file) return [];
        return [{ tag: 'link', attrs: { rel: 'preload', href: `/${file}`, as: 'font', type: 'font/woff2', crossorigin: '' }, injectTo: 'head-prepend' }];
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  // Netlify sets URL (the site's main address) during builds. Use it when VITE_SITE_URL is not set,
  // so robots.txt, sitemap.xml, canonical and og:url point to the real site. (Vite reads
  // process.env after this config runs, so import.meta.env.VITE_SITE_URL gets it too.)
  if (!env.VITE_SITE_URL && process.env.URL) {
    env.VITE_SITE_URL = process.env.URL.replace(/\/$/, '');
    process.env.VITE_SITE_URL = env.VITE_SITE_URL;
  }
  return {
    plugins: [react(), seoFiles(env.VITE_SITE_URL, env.VITE_API_URL), socialImage(env.VITE_SITE_URL), preloadHeadingFont()],
    server: {
      port: 5173,
      proxy: {
        '/api': 'http://localhost:5000',
        '/uploads': 'http://localhost:5000',
      },
    },
    build: {
      target: 'es2019',
      sourcemap: false,
      chunkSizeWarningLimit: 700,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/three')) return 'three';
            if (id.includes('node_modules/react') || id.includes('node_modules/scheduler')) return 'react';
          },
        },
      },
    },
  };
});
