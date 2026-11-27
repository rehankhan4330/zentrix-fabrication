/**
 * Captures ad / referral attribution on the first page view of a session
 * (utm_* params, ?ref=indiamart, ?src=...) and keeps it in sessionStorage
 * so it can be sent with the enquiry.
 */
const KEY = 'zx_attr';

function safeGet() {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
}

export function detectChannel(a) {
  const s = `${a.utmSource} ${a.utmMedium} ${a.referrer}`.toLowerCase();
  if (/indiamart/.test(s)) return 'indiamart';
  if (/(facebook|instagram|\bfb\b|\big\b|meta)/.test(s)) return 'meta';
  if (/(whatsapp|\bwa\b)/.test(s)) return 'whatsapp';
  if (a.utmSource) return 'other';
  return 'website';
}

export function captureAttribution() {
  if (typeof window === 'undefined') return;
  const p = new URLSearchParams(window.location.search);
  const hasParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'ref', 'src'].some((k) => p.get(k));
  // Keep the first attribution of the session, unless a new tagged link (ad / IndiaMART) was opened.
  if (safeGet() && !hasParams) return;
  const clip = (v, n = 200) => (v || '').slice(0, n);
  const a = {
    utmSource: clip(p.get('utm_source') || p.get('ref') || p.get('src')),
    utmMedium: clip(p.get('utm_medium')),
    utmCampaign: clip(p.get('utm_campaign')),
    utmContent: clip(p.get('utm_content')),
    utmTerm: clip(p.get('utm_term')),
    referrer: clip(document.referrer && !document.referrer.startsWith(window.location.origin) ? document.referrer : '', 500),
    landingPath: clip(window.location.pathname, 300),
  };
  a.channel = detectChannel(a);
  try {
    sessionStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    /* storage blocked - attribution is best effort */
  }
}

export function getAttribution() {
  return (
    safeGet() || {
      utmSource: '',
      utmMedium: '',
      utmCampaign: '',
      utmContent: '',
      utmTerm: '',
      referrer: '',
      landingPath: typeof window !== 'undefined' ? window.location.pathname : '',
      channel: 'website',
    }
  );
}
