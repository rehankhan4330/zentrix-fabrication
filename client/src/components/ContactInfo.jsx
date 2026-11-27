import { telHref, useSettings, waHref } from '../hooks/useSettings.jsx';
import { track } from '../lib/track.js';

/** Contact block: renders only the values that exist. Returns null when nothing is set. */
export default function ContactInfo() {
  const s = useSettings();
  const rows = [
    s.phone && {
      k: 'Call',
      v: s.phone,
      href: telHref(s.phone),
      onClick: () => track('Contact', { method: 'call' }),
    },
    s.whatsappNumber && {
      k: 'WhatsApp',
      v: `+${s.whatsappNumber}`,
      href: waHref(s.whatsappNumber),
      ext: true,
      onClick: () => track('Contact', { method: 'whatsapp' }),
    },
    s.email && { k: 'E-mail', v: s.email, href: `mailto:${s.email}` },
    s.area && { k: 'Area', v: s.area, href: s.mapUrl, ext: Boolean(s.mapUrl) },
    s.workingHours && { k: 'Hours', v: s.workingHours },
  ].filter(Boolean);

  if (!rows.length) return null;
  return (
    <dl className="contact-info clay-card">
      {rows.map((r) => (
        <div key={r.k} className="contact-row">
          <dt className="label-mono">{r.k}</dt>
          <dd>
            {r.href ? (
              <a href={r.href} onClick={r.onClick} {...(r.ext ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                {r.v}
              </a>
            ) : (
              r.v
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
