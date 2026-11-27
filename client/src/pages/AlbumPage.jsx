import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Header from '../components/Header.jsx';
import QuoteForm from '../components/QuoteForm.jsx';
import Footer from '../components/Footer.jsx';
import WhatsAppButton, { WhatsAppIcon } from '../components/WhatsAppButton.jsx';
import StickyBar from '../components/StickyBar.jsx';
import Seo from '../components/Seo.jsx';
import { albums as copy } from '../content/site.js';
import { api, assetUrl } from '../lib/api.js';
import { track } from '../lib/track.js';
import { useSettings, waHref } from '../hooks/useSettings.jsx';
import NotFound from './NotFound.jsx';

const Lightbox = lazy(() => import('../components/Lightbox.jsx'));

const PAGE = 60;
const plural = (n) => `${n} ${n === 1 ? 'photo' : 'photos'}`;
// Only photos are shown for now. Videos (reels) can be added here later via item.type.
const isPhoto = (it) => !it.type || it.type === 'photo';

/** Synchronous copy inside the click (works in every browser, no permission prompt). */
function legacyCopy(text) {
  const t = document.createElement('textarea');
  t.value = text;
  t.setAttribute('readonly', '');
  t.style.position = 'fixed';
  t.style.opacity = '0';
  document.body.appendChild(t);
  t.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  t.remove();
  return ok;
}

/** Copies text; never hangs (the async clipboard API can stay pending behind a permission prompt). */
async function copyText(text) {
  if (legacyCopy(text)) return true;
  if (!navigator.clipboard?.writeText) return false;
  try {
    await Promise.race([navigator.clipboard.writeText(text), new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 1500))]);
    return true;
  } catch {
    return false;
  }
}

/** /gallery/:slug - one album: thumbnail grid (loaded in pages), lightbox over the whole album. */
export default function AlbumPage() {
  const { slug } = useParams();
  const { whatsappNumber } = useSettings();
  const [data, setData] = useState({ status: 'loading', album: null, items: [], total: 0 });
  const [open, setOpen] = useState(-1);
  const [copied, setCopied] = useState(false);
  const pageRef = useRef({ page: 0, pages: 1 });
  const loading = useRef(false);
  const gen = useRef(0);
  const sentinel = useRef(null);
  const lastFocus = useRef(null);

  /** Loads the next page. Returns false when there is nothing more (or it failed). */
  const loadNext = useCallback(async () => {
    const p = pageRef.current;
    if (loading.current || p.page >= p.pages) return false;
    loading.current = true;
    const g = gen.current;
    const page = p.page + 1;
    try {
      const d = await api(`/api/gallery/${encodeURIComponent(slug)}?page=${page}&limit=${PAGE}`);
      if (g !== gen.current) return false;
      pageRef.current = { page: d.page, pages: d.pages };
      setData((prev) => ({ status: 'ok', album: d.album, total: d.total, items: page === 1 ? d.items : [...prev.items, ...d.items] }));
      return true;
    } catch (err) {
      if (g === gen.current && page === 1) setData((prev) => ({ ...prev, status: err.status === 404 ? 'missing' : 'error' }));
      return false;
    } finally {
      if (g === gen.current) loading.current = false;
    }
  }, [slug]);

  const loadAll = useCallback(async () => {
    while (pageRef.current.page < pageRef.current.pages) {
      if (!(await loadNext())) break;
    }
  }, [loadNext]);

  useEffect(() => {
    gen.current += 1;
    loading.current = false;
    pageRef.current = { page: 0, pages: 1 };
    setData({ status: 'loading', album: null, items: [], total: 0 });
    setOpen(-1);
    loadNext();
  }, [slug, loadNext]);

  // Infinite scroll: load the next page when the end of the grid comes near.
  const hasMore = data.status === 'ok' && data.items.length < data.total;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore) return undefined;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && loadNext(), { rootMargin: '800px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, data.items.length, loadNext]);

  if (data.status === 'missing') return <NotFound />;

  const { album } = data;
  const photos = data.items.filter(isPhoto);
  const pageUrl = typeof window !== 'undefined' ? `${window.location.origin}/gallery/${slug}` : `/gallery/${slug}`;
  const wa = album ? waHref(whatsappNumber, copy.askText(album.name, pageUrl)) : '';

  const share = async () => {
    const ok = await copyText(pageUrl);
    setCopied(ok ? 'yes' : 'manual');
    if (ok) setTimeout(() => setCopied(false), 2500);
  };

  return (
    <>
      {album ? (
        <Seo title={copy.pageTitle(album)} description={copy.pageDescription(album)} path={`/gallery/${slug}`} image={album.cover?.url} />
      ) : (
        <Seo title="Gallery | Zentrix Fabrication" description="Photos of our work." path={`/gallery/${slug}`} />
      )}
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header />
      <main id="main" className="album-page">
        <section className="section album-section" aria-labelledby="album-title">
          <div className="wrap">
            <Link to="/#gallery" className="back-link">
              <span aria-hidden="true">←</span> {copy.back}
            </Link>
            {data.status === 'error' && (
              <p className="form-error" role="alert">
                This album could not be loaded. Please check your connection and try again.{' '}
                <button type="button" className="btn btn-sm" onClick={() => window.location.reload()}>
                  Try again
                </button>
              </p>
            )}
            {data.status === 'loading' && <p className="muted album-loading">Loading photos...</p>}
            {album && (
              <>
                <div className="album-head">
                  <div>
                    {album.category && <p className="kicker label-mono">{album.category}</p>}
                    <h1 id="album-title" className="section-title steel-text">
                      {album.name}
                    </h1>
                    {album.description && <p className="lead">{album.description}</p>}
                  </div>
                  <div className="album-actions">
                    <span className="album-total label-mono">{plural(data.total)}</span>
                    <button type="button" className="btn btn-sm" onClick={share}>
                      {copied === 'yes' ? copy.copied : copy.share}
                    </button>
                    {wa && (
                      <a
                        className="btn btn-sm btn-wa"
                        href={wa}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => track('Contact', { method: 'whatsapp', placement: 'album' })}
                      >
                        <WhatsAppIcon size={18} /> {copy.ask}
                      </a>
                    )}
                    <span className="sr-only" role="status">
                      {copied === 'yes' ? copy.copied : ''}
                    </span>
                    {copied === 'manual' && (
                      <label className="share-manual">
                        <span className="muted small">Copy this link:</span>
                        <input readOnly value={pageUrl} onFocus={(e) => e.target.select()} autoFocus />
                      </label>
                    )}
                  </div>
                </div>

                <ul className="photo-grid">
                  {photos.map((it, k) => (
                    <li key={it._id}>
                      <button
                        type="button"
                        className="photo-tile"
                        aria-label={`Open photo ${k + 1} of ${data.total}${it.caption ? `: ${it.caption}` : ''}`}
                        onClick={(e) => {
                          lastFocus.current = e.currentTarget;
                          setOpen(k);
                          loadAll(); // the lightbox covers the whole album
                        }}
                      >
                        <img
                          src={assetUrl(it.thumbUrl || it.url)}
                          alt={it.caption || `${album.name}, photo ${k + 1}`}
                          loading={k < 8 ? 'eager' : 'lazy'}
                          decoding="async"
                          width="300"
                          height="300"
                        />
                      </button>
                    </li>
                  ))}
                </ul>
                <div ref={sentinel} className="photo-sentinel" aria-hidden="true" />
                {hasMore && (
                  <p className="load-more">
                    <button type="button" className="btn" onClick={loadNext}>
                      {copy.loadMore} ({data.items.length} / {data.total})
                    </button>
                  </p>
                )}
              </>
            )}
          </div>
        </section>
        <QuoteForm compact />
      </main>
      <Footer />
      <WhatsAppButton />
      <StickyBar key={`bar-${slug}`} />

      {album && open >= 0 && photos.length > 0 && (
        <Suspense fallback={null}>
          <Lightbox
            key={slug}
            title={album.name}
            category={album.category}
            images={photos}
            start={open}
            total={data.total}
            onClose={() => {
              setOpen(-1);
              lastFocus.current?.focus();
            }}
          />
        </Suspense>
      )}
    </>
  );
}
