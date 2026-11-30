import { Helmet } from 'react-helmet-async';
import { areas, brand, clientFacts, services } from '../content/site.js';
import { useSettings } from '../hooks/useSettings.jsx';

const SITE_URL = (import.meta.env.VITE_SITE_URL || '').replace(/\/$/, '');
/** 1200 x 630 sharing image rendered from the 3D models (client/public, `npm run cards:snap`). */
const DEFAULT_IMAGE = '/og-image.jpg';

/** Absolute URL: VITE_SITE_URL when set, otherwise the current origin (JSON-LD is read by JS-running crawlers). */
function absolute(url) {
  if (!url || /^https?:\/\//.test(url)) return url;
  const base = SITE_URL || (typeof window !== 'undefined' ? window.location.origin : '');
  return `${base}${url.startsWith('/') ? '' : '/'}${url}`;
}

/** LocalBusiness JSON-LD with ONLY known fields. */
function useLocalBusiness() {
  const s = useSettings();
  const data = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: brand.name,
    description: brand.description,
    logo: absolute(brand.mark),
    image: absolute(clientFacts.ogImage || DEFAULT_IMAGE),
    areaServed: areas.map((name) => ({ '@type': 'City', name })),
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Services',
      itemListElement: [
        [services.shopTitle, services.items],
        [services.steelTitle, services.steel],
      ].map(([group, items]) => ({
        '@type': 'OfferCatalog',
        name: group,
        itemListElement: items.map((it) => ({
          '@type': 'Offer',
          itemOffered: { '@type': 'Service', name: it.title, description: it.text, areaServed: areas.join(', ') },
        })),
      })),
    },
  };
  if (SITE_URL) data.url = SITE_URL;
  if (s.phone) data.telephone = s.phone;
  if (s.email) data.email = s.email;
  // s.area is the service area (Mumbai, Thane, Bhiwandi and Kalyan), not a street address: it is
  // covered by areaServed above. TODO(client): add a PostalAddress only when a real address is given.
  const sameAs = [s.instagram, s.facebook, s.indiamartUrl].filter(Boolean);
  if (sameAs.length) data.sameAs = sameAs;
  return data;
}

/**
 * Per-page title, description, canonical, Open Graph and Twitter tags.
 * og:image / twitter:image are static in index.html (added by vite.config.js) so link
 * previews on WhatsApp / Facebook work without JavaScript.
 */
export default function Seo({ title, description, path = '/', noindex = false, localBusiness = false, image = '' }) {
  const ld = useLocalBusiness();
  const canonical = SITE_URL ? `${SITE_URL}${path}` : '';
  const img = absolute(image || clientFacts.ogImage || DEFAULT_IMAGE);
  return (
    <Helmet>
      <html lang="en" />
      <title>{title}</title>
      <meta name="description" content={description} />
      {noindex && <meta name="robots" content="noindex, nofollow" />}
      {canonical && <link rel="canonical" href={canonical} />}
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content={brand.name} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      {canonical && <meta property="og:url" content={canonical} />}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      {/* Page image (album cover, else the site image). The static copy in index.html serves crawlers without JS. */}
      <meta property="og:image" content={img} />
      <meta name="twitter:image" content={img} />
      {localBusiness && <script type="application/ld+json">{JSON.stringify(ld)}</script>}
    </Helmet>
  );
}
