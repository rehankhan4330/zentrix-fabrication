import { useCallback, useEffect, useRef, useState } from 'react';
import { assetUrl } from '../lib/api.js';

const SWIPE_PX = 40;

/**
 * Photo gallery modal for one project: arrows, swipe, keyboard (Left / Right / Esc),
 * thumbnail strip, caption. Only the current photo is loaded; neighbours are preloaded.
 */
export default function Lightbox({ project, images, onClose }) {
  const n = images.length;
  const [i, setI] = useState(0);
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const stripRef = useRef(null);
  const swipe = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const go = useCallback((d) => setI((x) => (x + d + n) % n), [n]);
  const cur = images[i];
  const alt = cur.alt || (n > 1 ? `${project.title}, photo ${i + 1} of ${n}` : project.title);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      } else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'Tab') {
        // keep focus inside the dialog
        const f = dialogRef.current?.querySelectorAll('button');
        if (!f?.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [go]);

  // Preload the neighbours and keep the active thumbnail in view.
  useEffect(() => {
    if (n < 2) return;
    for (const k of [(i + 1) % n, (i - 1 + n) % n]) {
      const im = new Image();
      im.src = assetUrl(images[k].url);
    }
    stripRef.current?.children[i]?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [i, n, images]);

  const onPointerDown = (e) => {
    swipe.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s || n < 2) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
  };
  const backdrop = (e) => {
    if (e.target === e.currentTarget) onClose();
  };

  return (
    <div ref={dialogRef} className="lightbox" role="dialog" aria-modal="true" aria-label={`${project.title}: photos`} onClick={backdrop}>
      <div className="lb-top">
        <span className="lb-count label-mono" aria-hidden={n < 2}>
          {n > 1 ? `${i + 1} / ${n}` : ''}
        </span>
        <button ref={closeRef} type="button" className="btn btn-icon lb-close" aria-label="Close gallery" onClick={onClose}>
          ×
        </button>
      </div>

      <div
        className="lb-stage"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          swipe.current = null;
        }}
        onClick={backdrop}
      >
        <img
          key={cur.url}
          className="lb-img"
          src={assetUrl(cur.url)}
          alt={alt}
          width={cur.width || undefined}
          height={cur.height || undefined}
          decoding="async"
          draggable="false"
          style={cur.thumbUrl && cur.thumbUrl !== cur.url ? { backgroundImage: `url("${assetUrl(cur.thumbUrl)}")` } : undefined}
        />
        {n > 1 && (
          <>
            <button type="button" className="btn btn-icon lb-prev" aria-label="Previous photo" onClick={() => go(-1)}>
              ‹
            </button>
            <button type="button" className="btn btn-icon lb-next" aria-label="Next photo" onClick={() => go(1)}>
              ›
            </button>
          </>
        )}
      </div>

      <div className="lb-caption">
        <strong>{project.title}</strong>
        {project.category && <span className="lb-cat"> · {project.category}</span>}
        {project.description && <span className="lb-desc">{project.description}</span>}
      </div>

      {n > 1 && (
        <ul className="lb-strip" ref={stripRef}>
          {images.map((img, k) => (
            <li key={img.url}>
              <button
                type="button"
                className="lb-thumb"
                aria-label={`Show photo ${k + 1} of ${n}`}
                aria-current={k === i ? 'true' : undefined}
                onClick={() => setI(k)}
              >
                <img src={assetUrl(img.thumbUrl || img.url)} alt="" loading="lazy" decoding="async" width="96" height="72" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="sr-only" aria-live="polite">
        {n > 1 ? `Photo ${i + 1} of ${n}` : ''}
      </p>
    </div>
  );
}
