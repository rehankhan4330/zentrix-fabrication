import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import App from './App.jsx';
import { captureAttribution } from './lib/utm.js';
import { initTracking } from './lib/track.js';
// Self-hosted fonts (latin subset, font-display: swap). Only the faces a page uses are downloaded.
// (package "exports" map "./latin-400" to "./latin-400.css")
import '@fontsource/barlow/latin-400';
import '@fontsource/barlow/latin-500';
import '@fontsource/barlow/latin-600';
import '@fontsource/barlow/latin-700';
import '@fontsource/big-shoulders-display/latin-700';
import '@fontsource/big-shoulders-display/latin-900';
import '@fontsource/space-mono/latin-400';
import '@fontsource/space-mono/latin-700';
import './styles/tokens.css';
import './styles/base.css';
import './styles/sections.css';
import './styles/viewer.css';
import './styles/mobile.css';

/**
 * Light-only safety net. If something (an extension, an injected user style, a browser that rewrites
 * page CSS) has made the page background dark, put the light colours back once. Runs on load and
 * once after 1 s, never in a loop, and does nothing at all on a normal light page (no flicker).
 * (Paint-time forced darkening such as Chrome "Auto Dark" does not change computed styles, so it
 * cannot be detected here; color-scheme "only light" is what opts out of that.)
 */
function keepLightTheme() {
  try {
    const root = document.documentElement;
    if (root.classList.contains('force-light')) return;
    const isDark = (el) => {
      if (!el) return false;
      const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
      if (!m || m.length < 3 || (m.length > 3 && Number(m[3]) === 0)) return false;
      const lin = (v) => {
        const c = Number(v) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * lin(m[0]) + 0.7152 * lin(m[1]) + 0.0722 * lin(m[2]) < 0.4;
    };
    if (!isDark(root) && !isDark(document.body)) return;
    for (const el of [root, document.body]) {
      el.style.setProperty('color-scheme', 'only light', 'important');
      el.style.setProperty('background-color', '#f4f6f8', 'important');
      el.style.setProperty('color', '#1b2430', 'important');
    }
    root.classList.add('force-light');
  } catch {
    /* never break the page over this */
  }
}
keepLightTheme();
window.setTimeout(keepLightTheme, 1000);

captureAttribution();
if (!window.location.pathname.startsWith('/admin')) initTracking();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HelmetProvider>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <App />
      </BrowserRouter>
    </HelmetProvider>
  </React.StrictMode>
);
