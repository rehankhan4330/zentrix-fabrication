import { Link } from 'react-router-dom';
import { brand, services } from '../content/site.js';
import { telHref, useSettings, waHref } from '../hooks/useSettings.jsx';
import { track } from '../lib/track.js';
import { Logo } from './Header.jsx';

export default function Footer() {
  const s = useSettings();
  const contact = [
    s.phone && { label: 'Phone', value: s.phone, href: telHref(s.phone), onClick: () => track('Contact', { method: 'call' }) },
    s.whatsappNumber && {
      label: 'WhatsApp',
      value: `+${s.whatsappNumber}`,
      href: waHref(s.whatsappNumber),
      onClick: () => track('Contact', { method: 'whatsapp' }),
    },
    s.email && { label: 'E-mail', value: s.email, href: `mailto:${s.email}` },
    s.area && { label: 'Area', value: s.area, href: s.mapUrl || '' },
    s.workingHours && { label: 'Hours', value: s.workingHours },
  ].filter(Boolean);
  const social = [
    s.instagram && { label: 'Instagram', href: s.instagram },
    s.facebook && { label: 'Facebook', href: s.facebook },
    s.indiamartUrl && { label: 'IndiaMART', href: s.indiamartUrl },
  ].filter(Boolean);

  return (
    <footer className="site-footer">
      <div className="wrap footer-grid">
        <div className="footer-brand">
          <Link to="/" aria-label="Zentrix Fabrication home">
            <Logo />
          </Link>
          <p>{brand.description}</p>
        </div>
        <div>
          <h2 className="footer-h">Services</h2>
          <ul className="footer-list">
            {[...services.items, ...services.steel].map((it) => (
              <li key={it.id}>
                <a href="/#services">{it.title}</a>
              </li>
            ))}
          </ul>
        </div>
        {contact.length > 0 && (
          <div>
            <h2 className="footer-h">Contact</h2>
            <ul className="footer-list">
              {contact.map((c) => (
                <li key={c.label}>
                  <span className="label-mono">{c.label}</span>{' '}
                  {c.href ? (
                    <a
                      href={c.href}
                      onClick={c.onClick}
                      {...(/^https?:/.test(c.href) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    >
                      {c.value}
                    </a>
                  ) : (
                    <span>{c.value}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        {social.length > 0 && (
          <div>
            <h2 className="footer-h">Follow</h2>
            <ul className="footer-list">
              {social.map((x) => (
                <li key={x.label}>
                  <a href={x.href} target="_blank" rel="noopener noreferrer">
                    {x.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="wrap footer-base">
        <p>
          © {new Date().getFullYear()} {brand.name}. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
