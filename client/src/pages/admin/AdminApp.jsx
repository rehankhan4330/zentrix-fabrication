import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { api } from '../../lib/api.js';
import { Logo } from '../../components/Header.jsx';
import Login from './Login.jsx';
import Dashboard from './Dashboard.jsx';
import Enquiries from './Enquiries.jsx';
import Projects from './Projects.jsx';
import GalleryAdmin from './GalleryAdmin.jsx';
import AlbumAdmin from './AlbumAdmin.jsx';
import Settings from './Settings.jsx';
import '../../styles/admin.css';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

function AuthProvider({ children }) {
  const [auth, setAuth] = useState({ status: 'checking', email: '' });
  const check = useCallback(async () => {
    try {
      const me = await api('/api/auth/me');
      setAuth({ status: 'in', email: me.email });
    } catch {
      setAuth({ status: 'out', email: '' });
    }
  }, []);
  useEffect(() => {
    check();
  }, [check]);
  const login = async (email, password) => {
    const me = await api('/api/auth/login', { method: 'POST', body: { email, password } });
    setAuth({ status: 'in', email: me.email });
  };
  const logout = async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setAuth({ status: 'out', email: '' });
  };
  /** Call when any admin request returns 401. */
  const expired = () => setAuth({ status: 'out', email: '' });
  return <AuthContext.Provider value={{ ...auth, login, logout, expired }}>{children}</AuthContext.Provider>;
}

/** api() wrapper that logs out on 401. */
export function useAdminApi() {
  const { expired } = useAuth();
  return useCallback(
    async (path, opts) => {
      try {
        return await api(path, opts);
      } catch (err) {
        if (err.status === 401) expired();
        throw err;
      }
    },
    [expired]
  );
}

function Protected({ children }) {
  const { status } = useAuth();
  const loc = useLocation();
  if (status === 'checking') return <div className="admin-loading">Checking session...</div>;
  if (status !== 'in') return <Navigate to="/admin/login" replace state={{ from: loc.pathname }} />;
  return children;
}

function Layout({ children }) {
  const { email, logout } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const links = [
    ['/admin', 'Dashboard', true],
    ['/admin/enquiries', 'Enquiries'],
    ['/admin/projects', 'Projects'],
    ['/admin/gallery', 'Gallery'],
    ['/admin/settings', 'Settings'],
  ];
  return (
    <div className="admin-shell">
      <header className="admin-top">
        <div className="admin-top-row">
          <NavLink to="/admin" className="brand-link" aria-label="Admin home">
            <Logo />
          </NavLink>
          <button
            type="button"
            className="btn btn-icon btn-sm admin-menu"
            aria-expanded={open}
            aria-controls="admin-nav"
            aria-label="Menu"
            onClick={() => setOpen((o) => !o)}
          >
            ☰
          </button>
          <nav id="admin-nav" className={`admin-nav ${open ? 'is-open' : ''}`} aria-label="Admin">
            {links.map(([to, label, end]) => (
              <NavLink key={to} to={to} end={end} onClick={() => setOpen(false)}>
                {label}
              </NavLink>
            ))}
            <a href="/" target="_blank" rel="noopener noreferrer">
              View site
            </a>
          </nav>
          <div className="admin-user">
            <span className="label-mono" title={email}>
              {email}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={async () => {
                await logout();
                nav('/admin/login');
              }}
            >
              Log out
            </button>
          </div>
        </div>
      </header>
      <main className="admin-main" id="main">
        {children}
      </main>
    </div>
  );
}

export default function AdminApp() {
  return (
    <AuthProvider>
      <Helmet>
        <title>Admin | Zentrix Fabrication</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <Routes>
        <Route path="login" element={<Login />} />
        <Route
          path="*"
          element={
            <Protected>
              <Layout>
                <Routes>
                  <Route index element={<Dashboard />} />
                  <Route path="enquiries" element={<Enquiries />} />
                  <Route path="projects" element={<Projects />} />
                  <Route path="gallery" element={<GalleryAdmin />} />
                  <Route path="gallery/:id" element={<AlbumAdmin />} />
                  <Route path="settings" element={<Settings />} />
                  <Route path="*" element={<Navigate to="/admin" replace />} />
                </Routes>
              </Layout>
            </Protected>
          }
        />
      </Routes>
    </AuthProvider>
  );
}
