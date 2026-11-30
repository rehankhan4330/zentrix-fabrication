import { hero } from '../content/site.js';
import { telHref, useSettings, useSettingsLoaded, waHref } from '../hooks/useSettings.jsx';
import { track } from '../lib/track.js';
import HeroStage from './HeroStage.jsx';
import ShowcaseStrip from './ShowcaseStrip.jsx';
import { WhatsAppIcon } from './WhatsAppButton.jsx';

const ICON_QUOTE = 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7';
const ICON_WALK = 'M4 21V4h16v17M8 21V8h8v13M12 14v2';
const ICON_CALL =
  'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z';

/** Small line icon shown on the left of the hero buttons on phones. */
function CtaIcon({ d }) {
  return (
    <svg className="cta-ico" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/**
 * @param {{ headline?: string[], lead?: string, kicker?: string, benefits?: string[], secondary?: boolean }} props
 */
export default function Hero({
  kicker = hero.kicker,
  headline = hero.headline,
  lead = hero.lead,
  benefits,
  secondary = true,
  showcase = false,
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
              <CtaIcon d={ICON_QUOTE} />
              <span className="cta-long">{hero.primaryCta}</span>
              <span className="cta-short">{hero.primaryCtaShort}</span>
            </a>
            {secondary && (
              <a href="#walk" className="btn btn-lg">
                <CtaIcon d={ICON_WALK} />
                <span className="cta-long">{hero.secondaryCta}</span>
                <span className="cta-short">{hero.secondaryCtaShort}</span>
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
                <CtaIcon d={ICON_CALL} />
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
                  <CtaIcon d={ICON_CALL} />
                  Call
                </span>
              </>
            )}
          </div>
          {showcase && <ShowcaseStrip />}
        </div>
        <HeroStage />
      </div>
    </section>
  );
}
