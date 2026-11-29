import { services } from '../content/site.js';
import { showModel } from '../lib/viewerStore.js';
import Reveal from './Reveal.jsx';

const ICONS = {
  rack: 'M6 4h36v40H6zM6 15h36M6 26h36M6 37h36',
  counter: 'M4 18h40v24H4zM4 18l4-8h32l4 8M14 26h20',
  glass: 'M8 4h32v40H8zM24 4v40M13 12l6-6M29 20l8-8',
  grill: 'M6 6h36v36H6zM15 6v36M24 6v36M33 6v36M6 24h36',
};

export default function Services() {
  return (
    <section id="services" className="section" aria-labelledby="services-title">
      <div className="wrap">
        <Reveal className="section-head">
          {services.kicker && <p className="kicker label-mono">{services.kicker}</p>}
          <h2 id="services-title" className="section-title steel-text">
            {services.title}
          </h2>
        </Reveal>
        <div className="card-grid card-grid-4">
          {services.items.map((s, i) => (
            <Reveal as="article" key={s.id} className="clay-card service-card" delay={i * 80}>
              <div className="service-head">
                <svg className="service-icon" viewBox="0 0 48 48" width="48" height="48" aria-hidden="true" focusable="false">
                  <path d={ICONS[s.model]} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" />
                </svg>
                <h3 className="card-title">{s.title}</h3>
                <button type="button" className="btn btn-xs card-cta" onClick={() => showModel(s.model)}>
                  View in 3D
                </button>
              </div>
              <p>{s.text}</p>
              <ul className="tick-list">
                {s.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </Reveal>
          ))}
        </div>
        <p className="finishes-line">{services.finishes}</p>
      </div>
    </section>
  );
}
