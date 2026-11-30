import { Link } from 'react-router-dom';
import { showcase } from '../content/site.js';
import { assetUrl } from '../lib/api.js';
import { useGallery } from '../hooks/useGallery.js';

/**
 * "Our work at a glance": one cover photo per published album, in gallery order, scrolling sideways.
 * Renders nothing until the gallery API answers with albums (and nothing at all if it fails or is empty).
 */
export default function ShowcaseStrip() {
  const albums = useGallery().filter((a) => a.cover);
  if (!albums.length) return null;
  return (
    <nav className="showcase" aria-label={showcase.title}>
      <p className="showcase-title label-mono">{showcase.title}</p>
      <ul className="showcase-row">
        {albums.map((a) => (
          <li key={a._id}>
            <Link to={`/gallery/${a.slug}`} className="showcase-tile">
              <img
                src={assetUrl(a.cover.thumbUrl || a.cover.url)}
                alt={a.cover.caption || a.name}
                loading="lazy"
                decoding="async"
                width="600"
                height="450"
              />
              <span className="showcase-name">{a.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
