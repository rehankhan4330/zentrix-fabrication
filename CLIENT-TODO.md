**Set: phone, WhatsApp, e-mail (zentrixfabrication@gmail.com) and service area (Mumbai, Thane, Bhiwandi and Kalyan). Still open: street address and working hours (hidden until given), Instagram / Facebook / IndiaMART links. Before going live: fix `CLOUDINARY_API_SECRET` and run `npm run migrate:cloudinary -w server` (see DEPLOY.md).**

# CLIENT-TODO — facts only the business owner can give

Nothing below was invented. While a value is empty, the related UI is hidden automatically.

## Fill in the admin panel → Settings (`/admin/settings`)
Stored in MongoDB (`Setting` model, `server/src/models/Setting.js`). Read by the site from `GET /api/settings`.

| Item | Shows | Hidden while empty |
|---|---|---|
| Phone number | Hero "Call", mobile sticky bar "Call", contact block, footer, JSON-LD | yes |
| WhatsApp number (digits + country code, e.g. 9198xxxxxxxx) | Hero "WhatsApp", sticky bar, "or message us on WhatsApp", configurator "Send this design on WhatsApp", floating button (desktop), footer | yes |
| Address / area | contact block, footer, JSON-LD address | yes |
| E-mail | contact block, footer, JSON-LD | yes |
| Working hours | contact block, footer | yes |
| Google Maps link | makes the area clickable | yes |
| Instagram / Facebook links | footer "Follow", JSON-LD `sameAs` | yes |
| IndiaMART profile link | footer "Follow", JSON-LD `sameAs` | yes |

## Content you need to supply
| Item | Where |
|---|---|
| Real work photos (3 to 5 finished jobs) | Admin → Projects. The "Our work" section and its nav link appear once one is published |
| Domain (canonical, OG url, sitemap, robots) | `client/.env` → `VITE_SITE_URL` |
| og:image 1200×630 with a solid background (current one is the logo PNG with a white wordmark on transparent) | put the file in `client/public/` and set `brand.logo` / `clientFacts.ogImage` in `client/src/content/site.js` |
| Logo SVGs (`zentrix-mark.svg`, `zentrix-favicon.svg`); the mark now used is a crop of `zentrix-logo-for-dark-bg.png`, `favicon.svg` is still a placeholder | `client/public/` + `brand.mark` in `client/src/content/site.js` |
| Meta Pixel ID / GA4 ID | `client/.env` → `VITE_META_PIXEL_ID`, `VITE_GA_ID` |
| Years of experience, shops fitted, GST (not shown anywhere yet) | `client/src/content/site.js` → `clientFacts` |
| MongoDB connection with DB name in the path (`…/zentrix?…`), and allow the server's IP in Atlas | `server/.env` → `MONGODB_URI` |
| Lead e-mails: verify your domain in Resend, then `MAIL_TRANSPORT=resend`, `MAIL_FROM`, `LEAD_NOTIFY_EMAIL` | `server/.env` |

## Please confirm the wording
- Service texts, the 3 process steps and the landing-page bullets in `client/src/content/site.js`.
- No testimonials, prices, certifications, years or client names are on the site. Add them only when real.
