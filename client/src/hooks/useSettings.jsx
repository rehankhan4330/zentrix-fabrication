import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api.js';

/** Contact settings managed in the admin panel. Every field defaults to '' (= hidden). */
export const EMPTY_SETTINGS = {
  phone: '',
  whatsappNumber: '',
  email: '',
  area: '',
  workingHours: '',
  instagram: '',
  facebook: '',
  indiamartUrl: '',
  mapUrl: '',
};

const SettingsContext = createContext({ settings: EMPTY_SETTINGS, loaded: false });

// Last known public contact settings, so repeat visits show the call / WhatsApp buttons at once.
const CACHE_KEY = 'zx_settings_v1';
function readCache() {
  try {
    const s = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    return s && typeof s === 'object' ? s : null;
  } catch {
    return null;
  }
}

export function SettingsProvider({ children }) {
  const [value, setValue] = useState(() => {
    const cached = readCache();
    return cached ? { settings: { ...EMPTY_SETTINGS, ...cached }, loaded: true } : { settings: EMPTY_SETTINGS, loaded: false };
  });

  useEffect(() => {
    const ctrl = new AbortController();
    let timer = 0;
    // A sleeping (Render free tier) or still-starting API: retry twice before giving up.
    // The last good copy (localStorage) stays in use meanwhile and after a final failure.
    const RETRY_MS = [1500, 4000];
    const attempt = (n) =>
      api('/api/settings', { signal: ctrl.signal })
        .then((s) => {
          setValue({ settings: { ...EMPTY_SETTINGS, ...s }, loaded: true });
          try {
            localStorage.setItem(CACHE_KEY, JSON.stringify(s));
          } catch {
            /* private mode: no cache */
          }
        })
        .catch((err) => {
          if (err.name === 'AbortError') return;
          if (n < RETRY_MS.length) {
            timer = setTimeout(() => attempt(n + 1), RETRY_MS[n]);
            return;
          }
          setValue((v) => (v.loaded ? v : { settings: EMPTY_SETTINGS, loaded: true }));
        });
    attempt(0);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, []);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  return useContext(SettingsContext).settings;
}

/** false until the settings request finished (or a cached copy exists). */
export function useSettingsLoaded() {
  return useContext(SettingsContext).loaded;
}

/** Helpers that return '' when the value is missing so callers can hide UI. */
export function telHref(phone) {
  const d = String(phone || '').replace(/[^\d+]/g, '');
  return d ? `tel:${d}` : '';
}

export function waHref(number, text = '') {
  const d = String(number || '').replace(/\D/g, '');
  if (!d) return '';
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
