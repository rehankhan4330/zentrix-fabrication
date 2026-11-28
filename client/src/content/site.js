/**
 * All website copy lives here.
 *
 * TODO(client) rule: anything the business has not confirmed stays EMPTY ('' or []).
 * Empty values hide their UI automatically. Contact details (phone, WhatsApp, e-mail, area,
 * hours, social links) are NOT here: they come from the admin panel (Settings) via /api/settings.
 * See CLIENT-TODO.md for the full list.
 *
 * NOTE: copy was written from the project brief because reference/index.html was not
 * available. Re-check against the reference when it arrives.
 */

export const brand = {
  name: 'Zentrix Fabrication',
  short: 'Zentrix',
  tagline: 'Shop racks, counters, glass and steel work',
  description:
    'Custom shop racks, display and cash counters, glass work and steel fabrication. Every job is drawn in 3D first, then built in steel and fitted at your shop.',
  /** Brand mark: square crop of the client's own logo file (client/public/zentrix-logo-for-dark-bg.png). */
  mark: '/zentrix-mark.png',
  /** Same mark as a 102 px WebP for the header/footer (shown at 34 px). */
  markWebp: '/zentrix-mark.webp',
  /** Full logo lockup supplied by the client (white wordmark, made for dark backgrounds). */
  logo: '/zentrix-logo-for-dark-bg.png',
};

/** TODO(client): fill these when known. Empty = hidden / not rendered. */
export const clientFacts = {
  ogImage: '', // TODO(client): full URL or /og-image.jpg placed in client/public (1200x630)
  yearsOfExperience: '', // TODO(client)
  shopsFitted: '', // TODO(client)
  gst: '', // TODO(client)
};

/** Header nav. "Our work" is inserted after Services only when the gallery has items. */
export const nav = [
  { id: 'services', label: 'Services' },
  { id: 'walk', label: 'Walk inside' },
  { id: 'design', label: 'Design your rack' },
];
export const navWork = { id: 'work', label: 'Our work' };
export const navGallery = { id: 'gallery', label: 'Gallery' };

/** Areas served (stated by the business). */
export const areas = ['Mumbai', 'Thane', 'Bhiwandi', 'Kalyan'];

export const hero = {
  kicker: areas.join(' · '),
  headline: ['Shop racks and counters,', 'made to fit your shop.'],
  lead: 'Steel and glass for medical, kirana, mobile and garment shops. Drawn in 3D first, fitted at your shop.',
  primaryCta: 'Get a free quote',
  secondaryCta: 'Walk inside a shop',
};

/** Models available in the 3D hero viewer. */
export const viewerModels = [
  { id: 'rack', label: 'Shop rack' },
  { id: 'counter', label: 'Counter' },
  { id: 'grill', label: 'Window grill' },
  { id: 'glass', label: 'Glass work' },
];

export const grillDesigns = [
  { id: 'straight', label: 'Straight bars' },
  { id: 'grid', label: 'Grid' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'sunrise', label: 'Sunrise arch' },
  { id: 'jaali', label: 'Jaali' },
];

/** Spec panel text. Deliberately no sizes or prices: every job is made to measure. */
export const viewerSpecs = {
  rack: {
    title: 'Shop rack',
    rows: [
      ['Type', 'Wall, island or double-sided'],
      ['Shelves', 'Number and spacing to suit your stock'],
      ['Size', 'Made to your wall measurements'],
    ],
  },
  counter: {
    title: 'Display / cash counter',
    rows: [
      ['Type', 'Display or cash counter'],
      ['Top', 'Glass or solid top'],
      ['Size', 'Made to your shop layout'],
    ],
  },
  grill: {
    title: 'Window grill',
    rows: [
      ['Type', 'Fixed window grill'],
      ['Design', 'Choose a pattern below'],
      ['Size', 'Made to your window opening'],
    ],
  },
  glass: {
    title: 'Glass work',
    rows: [
      ['Type', 'Partitions, doors, shop fronts, counter glass'],
      ['Glass', 'Toughened glass'],
      ['Frame', 'Steel or aluminium'],
    ],
  },
};


export const walkthrough = {
  kicker: 'Walk inside a shop',
  title: 'Walk inside a shop',
  lead: 'Open the shutter and walk around a sample shop fitted with racks and counters, or tap the spots below.',
  hint: 'Drag to look. W A S D or the arrow buttons to walk.',
  shops: [
    { id: 'grocery', label: 'Grocery' },
    { id: 'medical', label: 'Medical' },
    { id: 'garments', label: 'Garments' },
    { id: 'mobile', label: 'Mobile' },
  ],
  hotspots: [
    { id: 'outside', label: 'Outside' },
    { id: 'entrance', label: 'Entrance' },
    { id: 'racks', label: 'Racks' },
    { id: 'counter', label: 'Counter' },
    { id: 'back', label: 'Back wall' },
  ],
  note: 'Sample shops for illustration. Your racks and counters are made to your own measurements.',
};

export const services = {
  kicker: 'What we build',
  title: 'What we build',
  finishes: 'Finishes: stainless steel, aluminium, powder-coated steel, mild steel, galvanised (GI). Toughened glass.',
  items: [
    {
      id: 'shop-racks',
      model: 'rack',
      title: 'Shop racks',
      text: 'Wall racks, island racks and double-sided racks in steel, sized to your walls and your stock.',
      points: ['Wall racks', 'Island racks', 'Double-sided racks'],
    },
    {
      id: 'display-counter',
      model: 'counter',
      title: 'Display and cash counters',
      text: 'Display counters and cash counters built to fit your shop layout, with glass or solid tops.',
      points: ['Display counters', 'Cash counters', 'Counter glass'],
    },
    {
      id: 'glass-work',
      model: 'glass',
      title: 'Glass work',
      text: 'Glass partitions, glass doors, shop fronts and counter glass, fitted with steel or aluminium frames.',
      points: ['Partitions', 'Doors', 'Shop fronts'],
    },
    {
      id: 'steel-fabrication',
      model: 'grill',
      title: 'Steel fabrication and grills',
      text: 'General steel fabrication for shops, and window grills in a range of patterns.',
      points: ['Steel fabrication', 'Window grills', 'Custom steel work'],
    },
  ],
};

export const process = {
  kicker: 'How it gets made',
  title: 'How it gets made',
  steps: [
    { title: 'Tell us about your shop', text: 'Send an enquiry or a WhatsApp message.' },
    { title: 'We measure and draw it in 3D', text: 'You approve the design before we build.' },
    { title: 'We build and fit it at your shop', text: 'Made in steel and glass, fitted in place.' },
  ],
};

export const quote = {
  kicker: 'Free quote',
  title: 'Get a free quote',
  lead: 'Tell us what you need. We will call you back to discuss your shop.',
  jobs: [
    { id: 'shop-racks', label: 'Shop racks' },
    { id: 'display-counter', label: 'Display counter' },
    { id: 'glass-work', label: 'Glass work' },
    { id: 'window-grills', label: 'Window grills' },
    { id: 'steel-fabrication', label: 'Steel fabrication' },
    { id: 'other', label: 'Other' },
  ],
  shopTypes: [
    { id: 'medical', label: 'Medical store' },
    { id: 'grocery', label: 'Kirana / grocery' },
    { id: 'mobile-electronics', label: 'Mobile / electronics' },
    { id: 'garments', label: 'Garments' },
    { id: 'other', label: 'Other' },
  ],
  submit: 'Request a call',
  orWhatsApp: 'or message us on WhatsApp',
  success: 'Thanks, we got your enquiry. We will call you soon.',
};

/** "Design your rack" configurator. No prices or estimates. */
export const configurator = {
  kicker: 'Design your rack',
  title: 'Design your rack',
  lead: 'Choose the size and finish. We will confirm the measurements at your shop.',
  /** id -> label, summary name, default shelves, enquiry shopType */
  shops: [
    { id: 'medical', label: 'Medical', name: 'Medical store', shelves: 6, shopType: 'medical' },
    { id: 'kirana', label: 'Kirana', name: 'Kirana store', shelves: 5, shopType: 'grocery' },
    { id: 'mobile', label: 'Mobile', name: 'Mobile shop', shelves: 4, shopType: 'mobile-electronics' },
    { id: 'garments', label: 'Garments', name: 'Garment shop', shelves: 4, shopType: 'garments' },
  ],
  length: { min: 4, max: 20, step: 1, initial: 8 },
  shelves: { min: 3, max: 8 },
  finishes: ['stainless', 'aluminium', 'powder', 'gi'],
  whatsapp: 'Send this design on WhatsApp',
  call: 'Request a call',
};

export const gallery = {
  kicker: 'Our work',
  title: 'Our work',
};

/** Photo albums ("Gallery" section + /gallery/:slug pages). */
export const albums = {
  kicker: 'Gallery',
  title: 'Photo gallery',
  lead: 'Browse photos of our work by type.',
  back: 'Back to gallery',
  share: 'Share',
  copied: 'Link copied',
  ask: 'Ask about this',
  loadMore: 'Load more photos',
  /** Prefilled WhatsApp text for "Ask about this". */
  askText: (name, url) => `Hello Zentrix Fabrication, I saw the "${name}" photos on your website (${url}). I would like to know more.`,
  /** Same wording as server/src/routes/galleryPage.js (link previews). */
  pageTitle: (a) => `${a.name} photos | Zentrix Fabrication`,
  pageDescription: (a) => a.description || `${a.count} ${a.count === 1 ? 'photo' : 'photos'} in the ${a.name} album by Zentrix Fabrication.`,
};

/** Landing pages for ads (/lp/:slug). Benefits only restate what the business does. */
export const landingPages = {
  'shop-racks': {
    model: 'rack',
    jobType: 'shop-racks',
    title: 'Custom shop racks | Zentrix Fabrication',
    description: 'Wall, island and double-sided shop racks in steel, drawn in 3D first and fitted at your shop.',
    headline: ['Shop racks', 'made for your walls.'],
    lead: 'Wall racks, island racks and double-sided racks in steel. Drawn in 3D first, then built and fitted at your shop.',
    benefits: [
      'Drawn in 3D before we build',
      'Made to your measurements',
      'Stainless, aluminium, powder-coated, mild steel or GI',
      'Fitted at your shop',
    ],
  },
  'display-counters': {
    model: 'counter',
    jobType: 'display-counter',
    title: 'Display and cash counters | Zentrix Fabrication',
    description: 'Display counters and cash counters in steel and glass, drawn in 3D first and fitted at your shop.',
    headline: ['Counters', 'that fit your shop.'],
    lead: 'Display counters and cash counters with glass or solid tops. Drawn in 3D first, then built and fitted at your shop.',
    benefits: ['Drawn in 3D before we build', 'Made to your shop layout', 'Glass or solid tops', 'Fitted at your shop'],
  },
  'glass-work': {
    model: 'glass',
    jobType: 'glass-work',
    title: 'Glass partitions, doors and shop fronts | Zentrix Fabrication',
    description: 'Toughened glass partitions, doors, shop fronts and counter glass with steel or aluminium frames.',
    headline: ['Glass work', 'that sells.'],
    lead: 'Glass partitions, glass doors, shop fronts and counter glass. Drawn first, then fitted at your shop.',
    benefits: ['Drawn before we build', 'Toughened glass', 'Steel or aluminium frames', 'Fitted at your shop'],
  },
  'medical-store-racks': {
    model: 'rack',
    jobType: 'shop-racks',
    shopType: 'medical',
    title: 'Medical store racks in Mumbai, Thane, Bhiwandi, Kalyan | Zentrix',
    description: 'Steel and glass racks for medical stores, drawn in 3D first, made to your measurements and fitted at your shop in Mumbai, Thane, Bhiwandi and Kalyan.',
    headline: ['Medical store racks,', 'made to fit your shop.'],
    lead: 'Steel racks with glass fronts for medicines and boxes. Drawn in 3D first, fitted at your shop.',
    benefits: ['Drawn in 3D before we build', 'Steel and glass, stainless or powder-coated', 'Made to your wall measurements', 'Fitted at your shop'],
  },
  'kirana-racks': {
    model: 'rack',
    jobType: 'shop-racks',
    shopType: 'grocery',
    title: 'Kirana and grocery shop racks in Mumbai, Thane | Zentrix',
    description: 'Wall and island racks in steel for kirana and grocery shops, drawn in 3D first and fitted at your shop in Mumbai, Thane, Bhiwandi and Kalyan.',
    headline: ['Kirana shop racks,', 'made to fit your shop.'],
    lead: 'Wall racks and island racks in steel for packs, jars and sacks. Drawn in 3D first, fitted at your shop.',
    benefits: ['Drawn in 3D before we build', 'Wall, island or double-sided racks', 'Made to your measurements', 'Fitted at your shop'],
  },
  'mobile-shop-counters': {
    model: 'counter',
    jobType: 'display-counter',
    shopType: 'mobile-electronics',
    title: 'Mobile shop counters and racks in Mumbai, Thane | Zentrix',
    description: 'Glass display counters, cash counters and accessory racks for mobile and electronics shops, drawn in 3D first and fitted at your shop.',
    headline: ['Mobile shop counters,', 'made to fit your shop.'],
    lead: 'Glass display counters, cash counters and accessory racks in steel and glass. Drawn in 3D first, fitted at your shop.',
    benefits: ['Drawn in 3D before we build', 'Glass display counters', 'Accessory racks with perforated backs', 'Fitted at your shop'],
  },
  'garment-shop-racks': {
    model: 'rack',
    jobType: 'shop-racks',
    shopType: 'garments',
    title: 'Garment shop racks and counters in Mumbai, Thane | Zentrix',
    description: 'Shelving, hanging rails and counters in steel for garment shops, drawn in 3D first and fitted at your shop in Mumbai, Thane, Bhiwandi and Kalyan.',
    headline: ['Garment shop racks,', 'made to fit your shop.'],
    lead: 'Shelving for folded clothes, hanging rails and counters in steel. Drawn in 3D first, fitted at your shop.',
    benefits: ['Drawn in 3D before we build', 'Shelves and hanging rails', 'Made to your measurements', 'Fitted at your shop'],
  },
};

export const seo = {
  home: {
    title: 'Shop racks & counters, Mumbai, Thane, Bhiwandi, Kalyan | Zentrix',
    description:
      'Shop racks, display counters and glass work for medical, kirana, mobile and garment shops in Mumbai, Thane, Bhiwandi and Kalyan. Drawn in 3D first.',
  },
};
