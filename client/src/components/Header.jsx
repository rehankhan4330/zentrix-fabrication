import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { brand, nav, navGallery, navWork } from '../content/site.js';
import { useProjects } from '../hooks/useProjects.js';
import { useGallery } from '../hooks/useGallery.js';

export function Logo() {
  return (
    <span className="logo">
      <img className="logo-mark" src={brand.markWebp} alt="Zentrix Fabrication logo" width="34" height="34" decoding="async" />
      <span className="logo-text" aria-hidden="true">
        <span className="logo-name">Zentrix</span>
        <span className="logo-sub">Fabrication</span>
      </span>
    </span>
  );
}

/**
 * @param {{ home?: boolean }} props  home=true: section links scroll on this page;
 *                                     otherwise they go to /#section.
 */
export default function Header({ home = false }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const href = (id) => (home ? `#${id}` : `/#${id}`);
  const close = () => setOpen(false);
  const projects = useProjects();
  const albums = useGallery();
  // "Our work" / "Gallery" only when those sections (#work / #gallery) are actually shown
  const links = [nav[0], ...(projects.length ? [navWork] : []), ...(albums.length ? [navGallery] : []), ...nav.slice(1)];

  return (
    <header className={`site-header ${scrolled ? 'is-scrolled' : ''} ${open ? 'is-open' : ''}`}>
      <div className="wrap header-row">
        <Link to="/" className="brand-link" aria-label="Zentrix Fabrication home" onClick={close}>
          <Logo />
        </Link>
        <nav id="site-nav" className="site-nav" aria-label="Main">
          <ul>
            {links.map((n) => (
              <li key={n.id}>
                <a href={href(n.id)} onClick={close}>
                  {n.label}
                </a>
              </li>
            ))}
            <li className="nav-cta-item">
              <a className="btn btn-primary btn-sm" href="#quote" onClick={close}>
                Get a quote
              </a>
            </li>
          </ul>
        </nav>
        <button
          type="button"
          className="menu-toggle btn btn-icon"
          aria-expanded={open}
          aria-controls="site-nav"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((o) => !o)}
        >
          <span className="burger" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        </button>
      </div>
    </header>
  );
}
