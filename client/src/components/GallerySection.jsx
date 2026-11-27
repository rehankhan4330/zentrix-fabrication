import { Link } from 'react-router-dom';
import { albums as copy } from '../content/site.js';
import { assetUrl } from '../lib/api.js';
import { useGallery } from '../hooks/useGallery.js';
import { imageSrcSet } from './ProjectsGallery.jsx';
import Reveal from './Reveal.jsx';

const plural = (n) => `${n} ${n === 1 ? 'photo' : 'photos'}`;

/** "Gallery" - folder cards of published albums with photos. Hidden when there are none. */
export default function GallerySection() {
  const items = useGallery();
  if (!items.length) return null;

  return (
    <section id="gallery" className="section" aria-labelledby="gallery-title">
      <div className="wrap">
        <Reveal className="section-head">
          <p className="kicker label-mono">{copy.kicker}</p>
          <h2 id="gallery-title" className="section-title steel-text">
            {copy.title}
          </h2>
          <p className="lead">{copy.lead}</p>
        </Reveal>
        <ul className="album-grid">
          {items.map((a) => (
            <li key={a._id}>
              <Link to={`/gallery/${a.slug}`} className="album-card">
                <span className="album-cover">
                  <img
                    src={assetUrl(a.cover.thumbUrl || a.cover.url)}
                    srcSet={imageSrcSet(a.cover)}
                    sizes="(max-width: 600px) 100vw, (max-width: 960px) 50vw, 384px"
                    alt={a.cover.caption || ''}
                    loading="lazy"
                    decoding="async"
                    width="800"
                    height="600"
                  />
                </span>
                <span className="album-body">
                  {a.category && <span className="label-mono">{a.category}</span>}
                  <span className="card-title album-name">{a.name}</span>
                  <span className="album-count">{plural(a.count)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
