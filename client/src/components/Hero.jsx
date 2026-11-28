import { hero } from '../content/site.js';
import { telHref, useSettings, useSettingsLoaded, waHref } from '../hooks/useSettings.jsx';
import { track } from '../lib/track.js';
import HeroStage from './HeroStage.jsx';
import { WhatsAppIcon } from './WhatsAppButton.jsx';

/**
 * @param {{ headline?: string[], lead?: string, kicker?: string, benefits?: string[], secondary?: boolean }} props
 */
export default function Hero({
  kicker = hero.kicker,
  headline = hero.headline,
  lead = hero.lead,
  benefits,
  secondary = true,
}) {
  const s = useSettings();
  const loaded = useSettingsLoaded();
  const wa = waHref(s.whatsappNumber, 'Hello Zentrix Fabrication, I would like a quote.');
  const tel = telHref(s.phone);
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="wrap hero-grid">
        <div className="hero-copy">
          <p className="kicker label-mono">{kicker}</p>
          <h1 id="hero-title" className="hero-title">
            {headline.map((line, i) => (
              <span key={line} className={`hero-line ${i === 1 ? 'accent' : 'steel-text'}`}>
                {i > 0 && ' '}
                {line}
              </span>
            ))}
          </h1>
          <p className="lead">{lead}</p>
          {benefits?.length > 0 && (
            <ul className="benefit-list">
              {benefits.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          )}
          <div className="cta-row">
            <a href="#quote" className="btn btn-primary btn-lg pulse">
              {hero.primaryCta}
            </a>
            {secondary && (
              <a href="#walk" className="btn btn-lg">
                {hero.secondaryCta}
              </a>
            )}
            {wa && (
              <a
                href={wa}
                className="btn btn-lg btn-wa"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => track('Contact', { method: 'whatsapp', placement: 'hero' })}
              >
                <WhatsAppIcon size={20} /> WhatsApp
              </a>
            )}
            {tel && (
              <a href={tel} className="btn btn-lg" onClick={() => track('Contact', { method: 'call', placement: 'hero' })}>
                Call
              </a>
            )}
            {!loaded && (
              // Same-size invisible placeholders while the contact settings load: no layout shift.
              <>
                <span className="btn btn-lg btn-wa cta-placeholder" aria-hidden="true">
                  <WhatsAppIcon size={20} /> WhatsApp
                </span>
                <span className="btn btn-lg cta-placeholder" aria-hidden="true">
                  Call
                </span>
              </>
            )}
          </div>
        </div>
        <HeroStage />
      </div>
    </section>
  );
}
