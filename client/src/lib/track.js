/**
 * Meta Pixel + GA4. Nothing loads and nothing runs unless the matching ID exists:
 *   VITE_META_PIXEL_ID, VITE_GA_ID
 * Events: PageView, Lead (enquiry sent), Contact (WhatsApp / call click), ViewContent (first 3D interaction).
 */
const PIXEL_ID = import.meta.env.VITE_META_PIXEL_ID || '';
const GA_ID = import.meta.env.VITE_GA_ID || '';

let started = false;
const once = new Set();

function loadScript(src) {
  const s = document.createElement('script');
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

export function initTracking() {
  if (started || typeof window === 'undefined') return;
  started = true;

  if (PIXEL_ID && !window.fbq) {
    const fbq = function (...args) {
      fbq.callMethod ? fbq.callMethod(...args) : fbq.queue.push(args);
    };
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = '2.0';
    fbq.queue = [];
    window.fbq = fbq;
    window._fbq = fbq;
    loadScript('https://connect.facebook.net/en_US/fbevents.js');
    window.fbq('init', PIXEL_ID);
  }

  if (GA_ID && !window.gtag) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', GA_ID, { send_page_view: false });
    loadScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`);
  }
}

const GA_NAMES = { Lead: 'generate_lead', Contact: 'contact', ViewContent: 'view_item' };

export function trackPageView(path) {
  if (PIXEL_ID && window.fbq) window.fbq('track', 'PageView');
  if (GA_ID && window.gtag) window.gtag('event', 'page_view', { page_path: path, page_location: window.location.href });
}

/** @param {'Lead'|'Contact'|'ViewContent'} name */
export function track(name, params = {}) {
  if (PIXEL_ID && window.fbq) window.fbq('track', name, params);
  if (GA_ID && window.gtag) window.gtag('event', GA_NAMES[name] || name, params);
}

/** Fires an event only once per page load (e.g. first 3D interaction). */
export function trackOnce(name, params) {
  if (once.has(name)) return;
  once.add(name);
  track(name, params);
}

export const trackingEnabled = Boolean(PIXEL_ID || GA_ID);
