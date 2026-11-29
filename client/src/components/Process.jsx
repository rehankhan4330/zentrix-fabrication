import { process } from '../content/site.js';
import Reveal from './Reveal.jsx';

export default function Process() {
  return (
    <section id="process" className="section" aria-labelledby="process-title">
      <div className="wrap">
        <Reveal className="section-head">
          {process.kicker && <p className="kicker label-mono">{process.kicker}</p>}
          <h2 id="process-title" className="section-title steel-text">
            {process.title}
          </h2>
        </Reveal>
        <Reveal as="ol" className="steps">
          {process.steps.map((s, i) => (
            <li key={s.title} className="step" style={{ '--i': i }}>
              <span className="step-num" aria-hidden="true">
                {String(i + 1).padStart(2, '0')}
              </span>
              <div className="clay-card step-card">
                <h3 className="card-title">{s.title}</h3>
                <p>{s.text}</p>
              </div>
            </li>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
