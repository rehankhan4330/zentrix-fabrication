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
