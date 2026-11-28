# Decisions

Choices made without asking (as instructed). Each can be changed.

## Reference file
- `reference/index.html` was not on disk during the whole build (checked at every phase and at the end). Styles, copy and 3D were written from section 2 of the brief. Every 3D file says **INTERIM** at the top. `PLAN.md` lists the steps to swap in the exact port.

## Design / content
- **Contrast.** `--weld #e8590c` on the light background is below WCAG AA for small text. It is used for large headings only. Small orange labels use `--weld-ink #b84707`. Orange buttons (primary and selected) use dark text (#1b1208) for AA contrast. If the reference uses white text on orange, keep the reference look and accept that only large text passes.
- **Service cards.** There are 4 cards: Shop racks, Display and cash counters, Glass work, Steel fabrication and grills. The fourth card's "View in 3D" opens the Window grill model.
- **Process steps.** The 5 steps are Enquiry, Measure, Draw in 3D, Fabricate, Fit. "Measure" comes from "fitted at the customer's shop" and "designed first". Remove it if not true.
- **Dimension drawing.** It shows labels ("WIDTH: YOUR WALL") instead of numbers, so no sizes are invented.
- **Spec panel.** It shows no sizes or prices. Every row says "made to your measurements".
- **Material descriptions.** These are general material facts (for example, GI is zinc-coated). They make no claims about the business.
- **Walkthrough shops.** Sign boards say "Sample Grocery / Medical / Garments" and posters say "Sample poster", so nothing looks like a real client.
- **Logo.** A simple SVG "Z" mark plus the wordmark. Replace it with the real logo when there is one.

## Tech
- **Express 4, not Express 5,** because `express-mongo-sanitize` breaks on Express 5's read-only `req.query`.
- **Server tests** use the built-in `node:test` + `supertest` + `mongodb-memory-server` (no Jest/Vitest dependency).
- **Dev DB fallback.** When `MONGODB_URI` points to localhost and nothing is listening, the server starts mongodb-memory-server **on the same port** with data in `server/.dev-db/`, so data survives restarts and `npm run seed:admin` works against it. It is never used in production or for remote URIs.
- **Project photos** follow the Ayat Furniture admin pattern: photos are uploaded one per request to `/api/admin/uploads` (sequential, with progress), the project is saved as JSON with an ordered `images` array (first = cover), and the server deletes files of photos removed on save or with the project. Unsaved uploads are discarded on remove / Cancel (the server refuses to discard a photo a saved project uses). Legacy `imageUrl` stays as a mirror of the cover. The public gallery modal is a lazy chunk (~1.5 kB gzip), no library.
- **Speed pass.** Fonts self-hosted with Fontsource (latin subsets, swap) instead of Google Fonts (no third-party connections); only the hero heading font (Big Shoulders Display 900) is preloaded. A metric-matched "Barlow Fallback" (local Arial, size-adjust) keeps text width identical before/after the web font loads. Hero and mobile-bar contact buttons keep their space (invisible placeholders) until settings load; settings are cached in localStorage for repeat visits. Grids use only the 600 px thumbnails. 3D: pixel ratio max 1.5 desktop / 1.25 mobile, shop shadows off on mobile (hero keeps a 512 px shadow because its ground is a shadow-only plane), shadow maps 1024, shared geometries for repeated decor. Express: compression, 1-year immutable `/assets`, no-cache `index.html`.
- **Deploy split.** Netlify proxies `/api/*` and `/uploads/*` to Render (status 200 rewrites) so the browser stays same-origin and the httpOnly SameSite=Lax cookie works without cross-site cookies; `TRUST_PROXY=2` (Netlify + Render proxies). Netlify's `URL` is the default `VITE_SITE_URL`. Production refuses to start without `MONGODB_URI`.
- **Gallery albums** are separate from Projects: `Album` + `AlbumItem` collections (items in their own collection so 300-photo albums can be paginated, reordered and moved cheaply). Same upload pipeline (browser compression -> `/api/admin/uploads` with `folder=gallery` -> sharp -> Cloudinary `zentrix/gallery` or local disk). Album photos are added to the album right after each upload (sequential), so a failure only affects that photo. A file can belong to one album item only (re-use is refused) so deleting never breaks another item. Cover = chosen item or the first photo. Public routes hide unpublished and empty albums; the album page is a lazy chunk and only the lightbox loads full-size images. Items have `type` (`photo` now, `video` reserved for reels). Static index.html meta tags carry `data-rh` so react-helmet replaces them per page (no duplicate description / og:image).
- **Photo storage: Cloudinary** (official `cloudinary` SDK), because Render's disk is wiped on every redeploy. Only the storage step changed: the processed WebP + 600 px thumbnail buffers go up with `upload_stream` as `zentrix/projects/<id>` / `<id>-thumb` (`asset_folder` set too, for accounts with dynamic folders). Public ids are derived from the urls on the server, never taken from the request, and urls are only accepted for our cloud + folder (or `/uploads/…`). No `f_auto,q_auto`: files are already WebP. Without the three variables the local disk is used (dev/tests); production logs a warning. The config check also catches the API key pasted as the secret. Cloudinary errors become a 502 with a fixed message; logged messages mask the key and secret. Tests mock `cloudinary.v2.uploader` (no network).
- **Uploads.** No size limit on the photo the admin picks: the browser compresses it first (canvas, EXIF orientation, max 2000 px, WebP or JPEG q0.82, aiming for < 1 MB; HEIC only where the browser can decode it, i.e. Safari). The server then accepts up to 25 MB raw, checks MIME, extension and the real file signature, and re-encodes every upload with `sharp` (auto-rotate, max 2000 px, WebP q82, lower quality only if still > 1 MB, metadata stripped). Corrupted files get a 400 with a clear message. HEIC is not decoded on the server (sharp's prebuilt binaries have no HEVC). Random 32-hex filenames.
- **Admin cookie.** `httpOnly`, `SameSite=Lax`, `Secure` in production, 8 h expiry.
- **Settings and projects** are sent with `Cache-Control: no-cache` (ETag revalidation), so admin edits show on the site straight away.
- **Attribution.** The first visit of a session is kept, but a new tagged link (`utm_*`, `ref`, `src`) overwrites it. A new ad click wins.
- **IP addresses** are stored only as an HMAC-SHA256 hash (keyed with `JWT_SECRET`).
- **Delete actions** in the admin use inline "Confirm / Cancel" buttons instead of browser `confirm()` popups.
- **Touch.** In the walkthrough, horizontal drag turns the view and vertical swipes scroll the page, so phones don't get trapped. Full screen allows all drags. Mouse drag also tilts up and down.
- **Sitemap and robots.txt** are generated at build time from `VITE_SITE_URL`. A placeholder domain is used when it's empty.
- **`node --watch`** replaces nodemon in dev.
- **Your env names are supported** (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `RESEND_API_KEY`, `LEAD_NOTIFY_EMAIL`, `MAIL_FROM`, `MAIL_TRANSPORT`). The older `SMTP_FROM` / `NOTIFY_EMAIL` still work as fallbacks.
- **Admin from env.** The admin is created on start only if it doesn't exist. It is never overwritten on start, so a password set with `seed:admin` isn't silently reset. If the env password differs, a warning says to run `npm run seed:admin`.
- **Resend** is called through its HTTP API with Node's built-in `fetch` (no extra package), with a 10 s timeout. A failed e-mail is logged (status + Resend message, never the key) and never fails the enquiry.
- **`MAIL_TRANSPORT=fake`** (also `console`) only logs "would send …" and sends nothing. Unknown values disable mail with a clear startup message.
- **Node 24** was found locally. The code targets Node 20+ (`engines` field).
