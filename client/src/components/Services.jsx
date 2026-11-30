import { useState } from 'react';
import { Link } from 'react-router-dom';
import { services } from '../content/site.js';
import { showModel } from '../lib/viewerStore.js';
import { useGallery } from '../hooks/useGallery.js';
import Reveal from './Reveal.jsx';

const ICONS = {
  rack: 'M6 4h36v40H6zM6 15h36M6 26h36M6 37h36',
  counter: 'M4 18h40v24H4zM4 18l4-8h32l4 8M14 26h20',
  glass: 'M8 4h32v40H8zM24 4v40M13 12l6-6M29 20l8-8',
  grill: 'M6 6h36v36H6zM15 6v36M24 6v36M33 6v36M6 24h36',
  railing: 'M4 44h8v-8h8v-8h8v-8h8v-8h8M10 36V22M26 20V6M10 22L42 4M10 29L42 11',
  glassRailing: 'M4 42h40M6 10h36M6 10v32M42 10v32M9 14h12v26H9zM27 14h12v26H27z',
  trolley: 'M17 12h14v28H17zM20 12V7h8v5M12 18h24M12 34h24M12 18v20M36 18v20M14 44a2 2 0 1 0 0.1 0M34 44a2 2 0 1 0 0.1 0',
  table: 'M4 14h40M8 14v28M40 14v28M8 34h32M8 18l32 14M40 18L8 32',
  cart: 'M4 10h40M8 10v8M40 10v8M8 18h32v18H8zM24 18v18M36 42a5 5 0 1 0 0.1 0M8 36v6',
};

function Icon({ name }) {
  return (
    <svg className="service-icon" viewBox="0 0 48 48" width="48" height="48" aria-hidden="true" focusable="false">
      <path d={ICONS[name]} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Card body: description, then the tick list with a static picture of the card's 3D model beside it
 * (public/cards/<id>.webp, made by `npm run cards:snap`). Without the picture the card keeps the
 * icon-only look.
 */
function CardBody({ id, title, text, points }) {
  const [hasImg, setHasImg] = useState(true);
  return (
    <>
      <p>{text}</p>
      <div className={`service-media ${hasImg ? '' : 'no-img'}`.trim()}>
        <ul className="tick-list">
          {points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        {hasImg && (
          <img
            className="card-model"
            src={`/cards/${id}.webp`}
            alt={`3D model of ${title.toLowerCase()}`}
            width="640"
            height="400"
            loading="lazy"
            decoding="async"
            onError={() => setHasImg(false)}
          />
        )}
      </div>
    </>
  );
}

export default function Services() {
  const albums = useGallery();
  const hasAlbum = (slug) => albums.some((a) => a.slug === slug);
  return (
    <section id="services" className="section" aria-labelledby="services-title">
      <div className="wrap">
        <Reveal className="section-head">
          {services.kicker && <p className="kicker label-mono">{services.kicker}</p>}
          <h2 id="services-title" className="section-title steel-text">
            {services.title}
          </h2>
        </Reveal>
        <h3 className="services-block-title label-mono">{services.shopTitle}</h3>
        <div className="card-grid card-grid-4">
          {services.items.map((s, i) => (
            <Reveal as="article" key={s.id} className="clay-card service-card" delay={i * 80}>
              <div className="service-head">
                <Icon name={s.model} />
                <h3 className="card-title">{s.title}</h3>
                <button type="button" className="btn btn-xs card-cta" onClick={() => showModel(s.model)}>
                  View in 3D
                </button>
              </div>
              <CardBody id={s.id} title={s.title} text={s.text} points={s.points} />
            </Reveal>
          ))}
        </div>
        <p className="finishes-line">{services.finishes}</p>

        <h3 className="services-block-title label-mono">{services.steelTitle}</h3>
        <div className="card-grid card-grid-3 card-grid-steel">
          {services.steel.map((s, i) => (
            <Reveal as="article" key={s.id} className="clay-card service-card steel-card" delay={i * 80}>
              <div className="service-head">
                <Icon name={s.icon} />
                <h3 className="card-title">{s.title}</h3>
                <button type="button" className="btn btn-xs card-cta" onClick={() => showModel('steel', { steel: s.steel })}>
                  View in 3D
                </button>
              </div>
              <CardBody id={s.id} title={s.title} text={s.text} points={s.points} />
              {hasAlbum(s.album) && (
                <Link to={`/gallery/${s.album}`} className="steel-link">
                  See photos
                </Link>
              )}
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
