import { quote } from '../../content/site.js';

export const STATUSES = ['new', 'contacted', 'quoted', 'won', 'lost'];
export const CHANNELS = ['website', 'indiamart', 'meta', 'whatsapp', 'other'];

export const jobLabel = (id) => quote.jobs.find((j) => j.id === id)?.label || id || '-';
export const shopLabel = (id) => quote.shopTypes.find((s) => s.id === id)?.label || id || '-';
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');

export function fmtDate(d) {
  if (!d) return '';
  return new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export const waLink = (phone) => `https://wa.me/91${String(phone).replace(/\D/g, '').slice(-10)}`;
export const telLink = (phone) => `tel:+91${String(phone).replace(/\D/g, '').slice(-10)}`;
