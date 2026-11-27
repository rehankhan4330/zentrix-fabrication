import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import Home from './pages/Home.jsx';
import LandingPage from './pages/LandingPage.jsx';
import NotFound from './pages/NotFound.jsx';
import { SettingsProvider } from './hooks/useSettings.jsx';
import { trackPageView } from './lib/track.js';

const AdminApp = lazy(() => import('./pages/admin/AdminApp.jsx'));
const AlbumPage = lazy(() => import('./pages/AlbumPage.jsx'));

function RouteEffects() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (pathname.startsWith('/admin')) return;
    trackPageView(pathname);
  }, [pathname]);
  useEffect(() => {
    if (hash) {
      // Wait a frame so the target section exists after navigation.
      requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView());
    } else {
      window.scrollTo(0, 0);
    }
  }, [pathname, hash]);
  return null;
}

export default function App() {
  return (
    <SettingsProvider>
      <RouteEffects />
      <Routes>
        <Route
          path="/admin/*"
          element={
            <Suspense fallback={<div className="admin-loading">Loading admin...</div>}>
              <AdminApp />
            </Suspense>
          }
        />
        <Route path="/" element={<Home />} />
        <Route path="/lp/:slug" element={<LandingPage />} />
        <Route
          path="/gallery/:slug"
          element={
            <Suspense fallback={<div className="page-loading">Loading...</div>}>
              <AlbumPage />
            </Suspense>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </SettingsProvider>
  );
}
