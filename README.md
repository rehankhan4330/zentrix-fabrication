# Zentrix Fabrication — website

React 18 + Vite client (three.js 0.128.0 3D viewers) and Node/Express + MongoDB API, in one npm-workspaces repo.

```
client/   React app (public site, ad landing pages, /admin)
server/   Express API, Mongoose models, uploads, tests
```

## Requirements
- Node 20+ and npm 10+
- MongoDB: Atlas, a local `mongod`, or nothing. In development the server starts a local fallback DB automatically (see below).

## Setup
```bash
npm install
cp server/.env.example server/.env     # then edit (Windows: copy)
cp client/.env.example client/.env
npm run dev                            # API on :5000, site on :5173
```
**Admin login:** set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `server/.env` and the admin is created on the first start. Or run `npm run seed:admin`, which uses those values if set and otherwise asks (hidden password input).

Open http://localhost:5173 (site) and http://localhost:5173/admin (admin).

**Dev database fallback.** If `MONGODB_URI` points to `127.0.0.1`/`localhost` and no MongoDB is running, the server prints a notice and starts `mongodb-memory-server` on that port. Data is kept in `server/.dev-db/`. `seed:admin` uses the same fallback. This never happens in production.

To use your own database, set `MONGODB_URI` in `server/.env`:
- Local: `mongodb://127.0.0.1:27017/zentrix`
- Atlas: `mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/zentrix?retryWrites=true&w=majority` (in Atlas → Network Access, allow your server's IP)

## Scripts (root)
| Script | What |
|---|---|
| `npm run dev` | API (auto-restart) + Vite dev server together |
| `npm run build` | Production build of the client → `client/dist` (also writes `sitemap.xml`, `robots.txt`) |
| `npm start` | Start the API (production) |
| `npm test` | Server tests (validation, auth, admin, uploads) with an in-memory MongoDB |
| `npm run lint` | ESLint for the client |
| `npm run seed:admin` | Create the admin, or reset its password |
| `npm run migrate:cloudinary -w server [-- --dry-run]` | Copy old local-disk project photos to Cloudinary (see "Photo storage") |

## Environment variables
**server/.env**
| Var | Required | Notes |
|---|---|---|
| `NODE_ENV` | yes | `development` locally, `production` on the server (secure cookie, no dev DB fallback) |
| `PORT` | no | default 5000 |
| `MONGODB_URI` | yes (prod) | see above. Put the DB name after the host (`…mongodb.net/zentrix?…`), otherwise MongoDB uses `test` |
| `JWT_SECRET` | yes (prod) | 64 random hex chars: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `CLIENT_ORIGIN` | yes | allowed browser origins, comma separated, e.g. `https://www.example.com` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | no | admin created on server start if it doesn't exist (password min 10 chars). An existing admin is never overwritten on start. To change the password, edit it and run `npm run seed:admin` |
| `MAIL_TRANSPORT` | no | `resend`, `smtp`, `fake` (logs only, sends nothing) or `none` |
| `RESEND_API_KEY` | for resend | Resend API key |
| `MAIL_FROM` | for resend/smtp | sender, on a domain verified in Resend, e.g. `Zentrix Leads <leads@yourdomain.com>` |
| `LEAD_NOTIFY_EMAIL` | for e-mails | where new enquiries are sent (comma separated for several) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | only for smtp | |
| `ADMIN_COOKIE_DOMAIN` | no | e.g. `.example.com` when API and site are on different sub-domains |
| `TRUST_PROXY` | no | `1` behind Nginx / Render / Railway etc. (correct client IP for rate limits) |
| `SERVE_CLIENT` | no | `1` = this server also serves `client/dist` (one-domain deploy) |
| `SITE_URL` | no | public website address used in the gallery sitemap and album link previews. Default: the first `CLIENT_ORIGIN` |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | yes on Render | project photos are stored on Cloudinary. Empty = local disk `server/uploads` (fine for development, **lost on every Render redeploy**). Cloudinary Console → Settings → API Keys: the secret is the long hidden value next to the numeric key, not the key itself |

On start the server prints one status line for each: `[db] connected…`, `[admin] …`, `[mailer] lead e-mails via resend to N recipient(s)` (or why they're disabled), `[uploads] project photos -> Cloudinary` (or `local disk` and why). API keys, secrets and passwords are never printed.

**client/.env** (public: these values end up in the browser)
| Var | Notes |
|---|---|
| `VITE_API_URL` | API base URL. **Leave empty** when the API is on the same domain (`/api`) |
| `VITE_SITE_URL` | `https://www.yourdomain.com`: canonical links, OG url, sitemap |
| `VITE_META_PIXEL_ID` | Meta Pixel. Nothing loads when empty |
| `VITE_GA_ID` | GA4 `G-…`. Nothing loads when empty |

## Routes
Site: `/`, `/lp/shop-racks`, `/lp/display-counters`, `/lp/glass-work`, `/gallery/:slug` (photo album), `*` (404)
Admin: `/admin/login`, `/admin` (dashboard), `/admin/enquiries`, `/admin/projects`, `/admin/gallery` (albums), `/admin/gallery/:id` (album photos), `/admin/settings`

API:
- Public: `POST /api/enquiries`, `GET /api/settings`, `GET /api/projects`, `GET /api/gallery` (published albums with photos), `GET /api/gallery/:slug?page=&limit=` (album + photos, max 100 per page), `GET /api/gallery/sitemap.xml`, `GET /api/health`
- Auth: `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- Admin (cookie): `GET /api/admin/stats`, `GET /api/admin/enquiries`, `PATCH|DELETE /api/admin/enquiries/:id`, `GET /api/admin/enquiries/export.csv`, `GET|PUT /api/admin/settings`, `GET|POST /api/admin/projects`, `PUT|DELETE /api/admin/projects/:id`, `PATCH /api/admin/projects/reorder`, `POST /api/admin/projects/bulk` (publish / unpublish / delete), `POST /api/admin/uploads` (one photo, multipart field `image`, optional field `folder=gallery`), `DELETE /api/admin/uploads` (discard an unsaved photo), `GET|POST /api/admin/albums`, `PATCH /api/admin/albums/reorder`, `GET|PUT|DELETE /api/admin/albums/:id`, `POST /api/admin/albums/:id/items` (add up to 50 uploaded photos), `PATCH /api/admin/albums/:id/items/reorder`, `PUT|DELETE /api/admin/albums/:id/items/:itemId`, `POST /api/admin/albums/:id/items/bulk` (delete / move)

## Ads and tracking
- Links with `utm_*`, `?ref=indiamart` or `?src=…` are remembered for the session and saved with the enquiry. The channel is set automatically (indiamart / meta / whatsapp / other / website).
- Suggested ad links: `https://yourdomain.com/lp/shop-racks?utm_source=instagram&utm_medium=paid&utm_campaign=racks-<month>`. IndiaMART profile link: `https://yourdomain.com/?ref=indiamart`
- Events: `PageView`, `Lead` (enquiry sent), `Contact` (WhatsApp or call click), `ViewContent` (first 3D interaction).

## Deploy
**Planned setup (Render API + Netlify site + Atlas + Cloudinary): follow [DEPLOY.md](DEPLOY.md)** (`render.yaml` and `netlify.toml` are ready; Netlify proxies `/api` to Render so the admin cookie works).

Other options:
### A. One domain (simplest): Node serves everything
1. `npm ci && npm run build` (with `VITE_API_URL` empty and `VITE_SITE_URL` set)
2. In `server/.env`: `NODE_ENV=production`, `SERVE_CLIENT=1`, `TRUST_PROXY=1`, `CLIENT_ORIGIN=https://www.yourdomain.com`, Atlas `MONGODB_URI`, new `JWT_SECRET`
3. `npm start` on any Node host (VPS with pm2, Render, Railway…). Put HTTPS in front (Nginx/Caddy or the host's TLS).
4. Admin: set `ADMIN_EMAIL` / `ADMIN_PASSWORD` (created on first start) or run `npm run seed:admin` once on the server. After the first login you can delete `ADMIN_PASSWORD` from the server env.

### B. Static client + separate API
- Client: deploy `client/dist` to any static host (Netlify, Vercel, Cloudflare Pages, Nginx). Add an SPA fallback (all paths → `index.html`). Set `VITE_API_URL=https://api.yourdomain.com` before building.
- Server: Node host with `CLIENT_ORIGIN=https://www.yourdomain.com` and `ADMIN_COOKIE_DOMAIN=.yourdomain.com`. Keep both on the same parent domain so the admin cookie works.

### Nginx example (one domain, static files + API proxy)
```nginx
server {
  server_name www.yourdomain.com;
  root /srv/zentrix/client/dist;
  location /api/     { proxy_pass http://127.0.0.1:5000; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme; client_max_body_size 26m; }
  location /uploads/ { proxy_pass http://127.0.0.1:5000; }
  location /assets/  { expires 1y; add_header Cache-Control "public, immutable"; }
  location /         { try_files $uri /index.html; }
}
```
**Project photos:** each project has up to 10 photos (first = cover); "Bulk add projects" creates one draft per photo ("Untitled project N", cannot be published until renamed). Photos of any size can be chosen: the browser shrinks each to max 2000 px WebP (~1 MB) and uploads them one by one to `/api/admin/uploads`; the server re-encodes every upload with sharp (auto-rotate, max 2000 px, WebP q82, metadata stripped) and makes a 600 px thumbnail. The server accepts raw files up to 25 MB as a fallback, so any proxy in front must allow at least 26 MB bodies on `/api/admin/uploads`.

### Gallery (photo albums)
- Admin > Gallery: albums ("Racks", "Counters", "Glass Work", "Window Grills" are created on the first server start, unpublished). Open an album, then "Add photos": select or drag up to 50 photos at a time (max 300 per album). Each photo is compressed in the browser and uploaded one by one with progress; a failed photo gets a Retry button while the rest continue. Drag to reorder, "Set as cover" (default cover = first photo), captions, multi-select to delete or move to another album.
- Website: the "Gallery" section (nav link, `#gallery`) lists published albums that have at least one photo as folder cards; it is hidden when there are none. `/gallery/:slug` shows the album: thumbnail grid loaded 60 at a time (infinite scroll + "Load more"), lightbox over the whole album, Share (copies the link) and "Ask about this" on WhatsApp (only when the WhatsApp number is set).
- SEO: album pages have their own title, description and og:image (album cover). robots.txt lists `/api/gallery/sitemap.xml` (album pages). With `SERVE_CLIENT=1` the server also puts the album title and cover into the HTML, so WhatsApp / Facebook link previews show the album; with a separate static host they show the site-wide image.
- Videos ("Reels") are prepared in the data model (`type: photo | video`) but not built yet.

### Photo storage: Cloudinary
- With the three `CLOUDINARY_*` variables set, every photo and its thumbnail are uploaded to Cloudinary: project photos in `zentrix/projects`, album photos in `zentrix/gallery` (public ids `zentrix/<folder>/<id>` and `<id>-thumb`). Deleting album photos or albums also deletes their files. The project stores `url` (https), `thumbUrl` and both public ids. Removing a photo (on Save), Cancel on an unsaved photo, deleting a project and bulk delete also delete both files on Cloudinary. A photo used by a saved project can never be discarded directly.
- Without the variables (local development, tests) photos go to `server/uploads/` (or `UPLOAD_DIR`) and are served from `/uploads/…`. In production the server logs a clear warning at start. Old `/uploads/…` photos keep working next to Cloudinary ones.
- **Render:** add `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` under the service's Environment, then redeploy. Check the log line `[uploads] project photos -> Cloudinary`. If Cloudinary is down or the keys are wrong, the admin sees "Could not save the photo to cloud storage (Cloudinary)" (HTTP 502) and nothing is half-saved.
- **Free tier:** Cloudinary's free plan gives a monthly credit allowance shared by storage, bandwidth and transformations (check the current numbers on cloudinary.com/pricing). At ~350 KB per photo + ~10 KB thumbnail that is thousands of photos. No Cloudinary transformations are used (files are already WebP), so delivery only counts bandwidth.
- **Move existing local photos:** `npm run migrate:cloudinary -w server -- --dry-run` lists what would be uploaded; `npm run migrate:cloudinary -w server` uploads every `/uploads/…` photo (and makes missing thumbnails), points the projects at the Cloudinary urls, keeps the local files and is safe to re-run. Run it where the old `server/uploads` folder still exists (e.g. locally with the production `MONGODB_URI`).
- Old single-photo projects keep working (converted on read and on save); `npm run migrate:images -w server` converts them in the database (safe to re-run, deletes nothing). `migrate:cloudinary` also handles them.

## Security notes
helmet (CSP), CORS allowlist, `express-mongo-sanitize`, 100 kb body limit, zod validation, honeypot field, rate limits (enquiries 5 / 15 min / IP, login 10 failed / 15 min), bcrypt cost 12, JWT in an httpOnly cookie, no stack traces in responses, hashed IPs, uploads checked by file signature and re-encoded.

## 3D
`client/src/three/` is loaded lazily (its own chunk) only when a 3D stage is near the viewport. **The current 3D code is an interim version** written while `reference/index.html` was missing. See `PLAN.md` for the port steps.

## Before going live: check by eye
- Run Lighthouse (Chrome DevTools → Lighthouse → Mobile) on the built site (`npm run build && npm run preview -w client` with the API running, or the deployed URL). Target 85+ performance.
- Test on a real phone: walkthrough D-pad, hotspots, full screen.
- Fill everything in `CLIENT-TODO.md`.
