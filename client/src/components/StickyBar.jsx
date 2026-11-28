import { useEffect, useState } from 'react';
import { telHref, useSettings, useSettingsLoaded, waHref } from '../hooks/useSettings.jsx';
import { track } from '../lib/track.js';
import { WhatsAppIcon } from './WhatsAppButton.jsx';

const MQ = '(max-width: 767px)';

/**
 * Mobile sticky contact bar: WhatsApp / Call (only when the number exists in Settings) + Quote.
 * Hidden on desktop, while the walk-through is full screen, and while the quote form is on screen.
 * Not rendered on admin pages.
 */
export default function StickyBar() {
  const s = useSettings();
  const loaded = useSettingsLoaded();
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia(MQ).matches);
  const [quoteOnScreen, setQuoteOnScreen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia(MQ);
    const on = () => setMobile(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    const el = document.getElementById('quote');
    if (!el || !('IntersectionObserver' in window)) return undefined;
    const io = new IntersectionObserver(([e]) => setQuoteOnScreen(e.isIntersecting), { threshold: 0.1 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const on = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);

  // bottom padding so the footer is never covered
  useEffect(() => {
    document.body.classList.toggle('has-sticky-bar', mobile);
    return () => document.body.classList.remove('has-sticky-bar');
  }, [mobile]);

  if (!mobile) return null;
  const wa = waHref(s.whatsappNumber, 'Hello Zentrix Fabrication, I would like a quote.');
  const tel = telHref(s.phone);
  const hidden = quoteOnScreen || fullscreen;

  return (
    <nav className={`sticky-bar ${hidden ? 'is-hidden' : ''}`} aria-label="Contact us" aria-hidden={hidden || undefined}>
      {wa && (
        <a
          className="btn btn-wa"
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track('Contact', { method: 'whatsapp', placement: 'sticky-bar' })}
        >
          <WhatsAppIcon size={20} /> WhatsApp
        </a>
      )}
      {tel && (
        <a className="btn" href={tel} onClick={() => track('Contact', { method: 'call', placement: 'sticky-bar' })}>
          Call
        </a>
      )}
      {!loaded && (
        // invisible same-size placeholders while the settings load: the Quote button does not jump
        <>
          <span className="btn btn-wa cta-placeholder" aria-hidden="true">
            <WhatsAppIcon size={20} /> WhatsApp
          </span>
          <span className="btn cta-placeholder" aria-hidden="true">
            Call
          </span>
        </>
      )}
      <a className="btn btn-primary" href="#quote">
        Quote
      </a>
    </nav>
  );
}
