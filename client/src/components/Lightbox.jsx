import { useCallback, useEffect, useRef, useState } from 'react';
import { assetUrl } from '../lib/api.js';

const SWIPE_PX = 40;

/**
 * Renders one gallery item. Only photos exist today; a "video" case (reels) can be added here
 * later without touching navigation, swipe, keyboard or the thumbnail strip.
 */
function Media({ item, alt }) {
  if (item.type && item.type !== 'photo') return null;
  return (
    <img
      key={item.url}
      className="lb-img"
      src={assetUrl(item.url)}
      alt={alt}
      width={item.width || undefined}
      height={item.height || undefined}
      decoding="async"
      draggable="false"
      style={item.thumbUrl && item.thumbUrl !== item.url ? { backgroundImage: `url("${assetUrl(item.thumbUrl)}")` } : undefined}
    />
  );
}

/**
 * Photo gallery modal (projects and albums): arrows, swipe, keyboard (Left / Right / Esc),
 * thumbnail strip, caption. Only the current photo is loaded full size; neighbours are preloaded.
 * `total` may be larger than images.length while an album is still loading its remaining pages.
 */
export default function Lightbox({ title, category = '', description = '', images, start = 0, total, onClose }) {
  const n = images.length;
  const count = Math.max(total || 0, n);
  const [i, setI] = useState(Math.min(start, Math.max(0, n - 1)));
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const stripRef = useRef(null);
  const swipe = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const go = useCallback((d) => setI((x) => (x + d + n) % n), [n]);
  const cur = images[i] || images[0];
  const alt = cur.alt || cur.caption || (count > 1 ? `${title}, photo ${i + 1} of ${count}` : title);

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
      if (images[k].type && images[k].type !== 'photo') continue;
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
    <div ref={dialogRef} className="lightbox" role="dialog" aria-modal="true" aria-label={`${title}: photos`} onClick={backdrop}>
      <div className="lb-top">
        <span className="lb-count label-mono" aria-hidden={count < 2}>
          {count > 1 ? `${i + 1} / ${count}` : ''}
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
        <Media item={cur} alt={alt} />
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
        <strong>{title}</strong>
        {category && <span className="lb-cat"> · {category}</span>}
        {cur.caption && <span className="lb-desc lb-item-caption">{cur.caption}</span>}
        {description && <span className="lb-desc">{description}</span>}
      </div>

      {n > 1 && (
        <ul className="lb-strip" ref={stripRef}>
          {images.map((img, k) => (
            <li key={img._id || img.url}>
              <button
                type="button"
                className="lb-thumb"
                aria-label={`Show photo ${k + 1} of ${count}`}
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
        {count > 1 ? `Photo ${i + 1} of ${count}` : ''}
      </p>
    </div>
  );
}
