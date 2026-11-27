import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import App from './App.jsx';
import { captureAttribution } from './lib/utm.js';
import { initTracking } from './lib/track.js';
import './styles/tokens.css';
import './styles/base.css';
import './styles/sections.css';
import './styles/viewer.css';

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
