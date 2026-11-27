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

export function SettingsProvider({ children }) {
  const [value, setValue] = useState({ settings: EMPTY_SETTINGS, loaded: false });

  useEffect(() => {
    const ctrl = new AbortController();
    api('/api/settings', { signal: ctrl.signal })
      .then((s) => setValue({ settings: { ...EMPTY_SETTINGS, ...s }, loaded: true }))
      .catch((err) => {
        if (err.name !== 'AbortError') setValue({ settings: EMPTY_SETTINGS, loaded: true });
      });
    return () => ctrl.abort();
  }, []);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  return useContext(SettingsContext).settings;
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
