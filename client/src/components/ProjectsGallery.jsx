import { lazy, Suspense, useCallback, useRef, useState } from 'react';
import { gallery } from '../content/site.js';
import { assetUrl } from '../lib/api.js';
import { useProjects } from '../hooks/useProjects.js';
import Reveal from './Reveal.jsx';

// Loaded only when a visitor opens a project (keeps the main bundle small).
const Lightbox = lazy(() => import('./Lightbox.jsx'));

/** Photos of a project (old single-image projects have only imageUrl). */
export const projectImages = (p) => (p.images?.length ? p.images : p.imageUrl ? [{ url: p.imageUrl }] : []);

/** thumb (600 px wide) + full (max 2000 px) as a srcset when the sizes are known. */
export function imageSrcSet(img) {
  if (!img.width || !img.thumbUrl || img.thumbUrl === img.url) return undefined;
  return `${assetUrl(img.thumbUrl)} ${Math.min(600, img.width)}w, ${assetUrl(img.url)} ${img.width}w`;
}

/** "Our work" - rendered ONLY when at least one published project exists. Never shows placeholders. */
export default function ProjectsGallery() {
  const items = useProjects();
  const [open, setOpen] = useState(null);
  const lastFocus = useRef(null);
  const close = useCallback(() => {
    setOpen(null);
    lastFocus.current?.focus();
  }, []);

  const list = items.filter((p) => projectImages(p).length);
  if (!list.length) return null;

  return (
    <section id="work" className="section" aria-labelledby="work-title">
      <div className="wrap">
        <Reveal className="section-head">
          <p className="kicker label-mono">{gallery.kicker}</p>
          <h2 id="work-title" className="section-title steel-text">
            {gallery.title}
          </h2>
        </Reveal>
        <ul className="card-grid card-grid-3 gallery-grid">
          {list.map((p) => {
            const imgs = projectImages(p);
            const cover = imgs[0];
            const more = imgs.length - 1;
            return (
              <li key={p._id} className="clay-card project-card">
                <button
                  type="button"
                  className="project-open"
                  onClick={(e) => {
                    lastFocus.current = e.currentTarget;
                    setOpen(p);
                  }}
                  aria-label={imgs.length > 1 ? `Open ${imgs.length} photos: ${p.title}` : `Open photo: ${p.title}`}
                >
                  <img
                    src={assetUrl(cover.thumbUrl || cover.url)}
                    srcSet={imageSrcSet(cover)}
                    sizes="(max-width: 600px) 100vw, (max-width: 960px) 50vw, 384px"
                    alt={cover.alt || p.title}
                    loading="lazy"
                    decoding="async"
                    width="800"
                    height="600"
                  />
                  {more > 0 && (
                    <span className="photo-count" aria-hidden="true">
                      +{more} {more === 1 ? 'photo' : 'photos'}
                    </span>
                  )}
                </button>
                <div className="project-body">
                  {p.category && <span className="label-mono">{p.category}</span>}
                  <h3 className="card-title">{p.title}</h3>
                  {p.description && <p>{p.description}</p>}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {open && (
        <Suspense fallback={null}>
          <Lightbox title={open.title} category={open.category} description={open.description} images={projectImages(open)} onClose={close} />
        </Suspense>
      )}
    </section>
  );
}
