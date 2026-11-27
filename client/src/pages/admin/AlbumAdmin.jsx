import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAdminApi, useAuth } from './AdminApp.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import { AlbumForm } from './GalleryAdmin.jsx';
import { assetUrl } from '../../lib/api.js';
import { ACCEPT, discardUpload, isPickable, preparePhoto, uploadPhoto } from './photoUpload.js';

const BATCH_MAX = 50;
const plural = (n, w = 'photo') => `${n} ${w}${n === 1 ? '' : 's'}`;
let seq = 0;

/** Admin > Gallery > album: bulk upload (sequential, retry on failure), reorder, cover, captions, move, delete. */
export default function AlbumAdmin() {
  const { id } = useParams();
  const call = useAdminApi();
  const { expired } = useAuth();
  const inputId = useId();
  const [album, setAlbum] = useState(null);
  const [items, setItems] = useState([]);
  const [maxItems, setMaxItems] = useState(300);
  const [albums, setAlbums] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(false);
  const [queue, setQueue] = useState([]); // uploads in progress / failed
  const [selected, setSelected] = useState(() => new Set());
  const [moveTo, setMoveTo] = useState('');
  const [ask, setAsk] = useState(null); // { type: 'bulk' } | { type: 'one', item }
  const [working, setWorking] = useState(false);
  const [dragId, setDragId] = useState(null);
  const [dropOver, setDropOver] = useState(false);

  const files = useRef(new Map()); // queue key -> original File (kept for retry)
  const pending = useRef([]); // keys waiting to run
  const running = useRef(false);
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const load = useCallback(async () => {
    try {
      const [d, list] = await Promise.all([call(`/api/admin/albums/${id}`), call('/api/admin/albums')]);
      setAlbum(d.album);
      setItems(d.items);
      setMaxItems(d.maxItems);
      setAlbums(list.items.filter((a) => a._id !== id));
      setSelected((s) => new Set([...s].filter((x) => d.items.some((it) => it._id === x))));
      setStatus('ok');
    } catch (e) {
      setStatus(e.status === 404 ? 'missing' : 'error');
      setError(e.message);
    }
  }, [call, id]);
  useEffect(() => {
    load();
  }, [load]);

  const busy = queue.some((q) => q.status !== 'failed');
  useEffect(() => {
    if (!busy) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);

  // ---------- upload queue ----------
  const patch = (key, p) => setQueue((q) => q.map((e) => (e.key === key ? { ...e, ...p } : e)));
  const present = (key) => queueRef.current.some((e) => e.key === key);

  const run = async () => {
    if (running.current) return;
    running.current = true;
    let addedAny = false;
    while (pending.current.length) {
      const key = pending.current.shift();
      const file = files.current.get(key);
      if (!file || !present(key)) continue;
      try {
        patch(key, { status: 'compressing', error: '' });
        const prepared = await preparePhoto(file);
        if (!present(key)) continue;
        patch(key, { status: 'uploading', progress: 0, note: prepared.note });
        const img = await uploadPhoto(prepared.file, (p) => patch(key, { progress: p }), 'gallery');
        if (!present(key)) {
          discardUpload(img.url);
          continue;
        }
        let added;
        try {
          added = await call(`/api/admin/albums/${id}/items`, {
            method: 'POST',
            body: { items: [{ url: img.url, thumbUrl: img.thumbUrl, width: img.width, height: img.height }] },
          });
        } catch (err) {
          discardUpload(img.url); // not saved in the album: remove the file again
          throw err;
        }
        files.current.delete(key);
        setQueue((q) => q.filter((e) => e.key !== key));
        setItems((list) => [...list, ...added.items]);
        setAlbum((a) => (a ? { ...a, count: (a.count || 0) + added.items.length } : a));
        addedAny = true;
      } catch (err) {
        if (err.status === 401) expired();
        patch(key, { status: 'failed', error: err.message });
      }
    }
    running.current = false;
    if (addedAny) load(); // refresh cover (auto = first photo) and counts
  };

  const addFiles = (fileList) => {
    const all = Array.from(fileList || []);
    if (!all.length) return;
    const good = all.filter(isPickable);
    const inFlight = queueRef.current.filter((e) => e.status !== 'failed').length;
    const room = Math.max(0, maxItems - itemsRef.current.length - inFlight);
    const take = good.slice(0, Math.min(BATCH_MAX, room));
    const notes = [];
    if (good.length < all.length) notes.push(`${plural(all.length - good.length, 'file')} skipped: not a JPEG, PNG or WebP photo.`);
    if (good.length > BATCH_MAX && room > BATCH_MAX) notes.push(`Up to ${BATCH_MAX} photos at a time: ${good.length - BATCH_MAX} not added, please add them in the next batch.`);
    else if (take.length < good.length) notes.push(`This album has room for ${room} more ${room === 1 ? 'photo' : 'photos'} (max ${maxItems}).`);
    setNotice('');
    setError(notes.join(' '));
    if (!take.length) return;
    const entries = take.map((f) => ({ key: `u${++seq}`, name: f.name, status: 'queued', progress: 0 }));
    entries.forEach((e, i) => files.current.set(e.key, take[i]));
    queueRef.current = [...queueRef.current, ...entries];
    setQueue((q) => [...q, ...entries]);
    pending.current.push(...entries.map((e) => e.key));
    run();
  };

  const retry = (key) => {
    patch(key, { status: 'queued', progress: 0, error: '' });
    pending.current.push(key);
    run();
  };
  const dropEntry = (key) => {
    files.current.delete(key);
    setQueue((q) => q.filter((e) => e.key !== key));
  };

  // ---------- album + items ----------
  const saveAlbum = async (body) => {
    setError('');
    try {
      const a = await call(`/api/admin/albums/${id}`, { method: 'PUT', body });
      setAlbum((prev) => ({ ...prev, ...a }));
      if ('coverItemId' in body) load();
    } catch (e) {
      setError(e.message);
    }
  };

  const saveOrder = async (list) => {
    try {
      await call(`/api/admin/albums/${id}/items/reorder`, { method: 'PATCH', body: { ids: list.map((x) => x._id) } });
      if (album?.autoCover) load(); // automatic cover = first photo
    } catch (e) {
      setError(e.message);
      load();
    }
  };
  const moveItem = (itemId, to) => {
    const list = itemsRef.current.slice();
    const from = list.findIndex((x) => x._id === itemId);
    if (from < 0 || to < 0 || to >= list.length || from === to) return;
    const [it] = list.splice(from, 1);
    list.splice(to, 0, it);
    setItems(list);
    saveOrder(list);
  };

  const saveCaption = async (it, caption) => {
    if ((it.caption || '') === caption.trim()) return;
    try {
      const updated = await call(`/api/admin/albums/${id}/items/${it._id}`, { method: 'PUT', body: { caption: caption.trim() } });
      setItems((list) => list.map((x) => (x._id === it._id ? { ...x, caption: updated.caption } : x)));
    } catch (e) {
      setError(e.message);
    }
  };

  const toggleSelect = (itemId) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(itemId)) n.delete(itemId);
      else n.add(itemId);
      return n;
    });

  const confirmDelete = async () => {
    setWorking(true);
    setError('');
    try {
      if (ask.type === 'one') {
        await call(`/api/admin/albums/${id}/items/${ask.item._id}`, { method: 'DELETE' });
        setNotice('Photo deleted.');
      } else {
        const r = await call(`/api/admin/albums/${id}/items/bulk`, { method: 'POST', body: { action: 'delete', ids: [...selected] } });
        setNotice(`Deleted ${plural(r.deleted)}.`);
        setSelected(new Set());
      }
      setAsk(null);
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setWorking(false);
    }
  };

  const moveSelected = async () => {
    if (!moveTo) return setError('Choose the album to move the photos to.');
    setWorking(true);
    setError('');
    try {
      const target = albums.find((a) => a._id === moveTo);
      const r = await call(`/api/admin/albums/${id}/items/bulk`, { method: 'POST', body: { action: 'move', ids: [...selected], targetAlbumId: moveTo } });
      setNotice(`Moved ${plural(r.moved)} to "${target?.name}".`);
      setSelected(new Set());
      setMoveTo('');
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setWorking(false);
    }
  };

  if (status === 'loading') return <p className="muted">Loading album...</p>;
  if (status !== 'ok' || !album) {
    return (
      <>
        <Link to="/admin/gallery" className="back-link">
          ← All albums
        </Link>
        <p className="form-error" role="alert">
          {status === 'missing' ? 'This album does not exist (any more).' : error}
        </p>
      </>
    );
  }

  const coverId = album.cover?._id;
  const room = maxItems - items.length;
  const filesIn = (e) => Array.from(e.dataTransfer?.types || []).includes('Files');
  const allSelected = items.length > 0 && selected.size === items.length;

  return (
    <>
      <Link to="/admin/gallery" className="back-link">
        ← All albums
      </Link>
      <div className="admin-head-row">
        <h1 className="admin-h1">{album.name}</h1>
        <div className="row-actions">
          <span className={`status-pill ${album.published ? 's-won' : 's-lost'}`}>{album.published ? 'Published' : 'Draft'}</span>
          <button
            type="button"
            className={`btn btn-sm${album.published ? '' : ' btn-primary'}`}
            aria-pressed={album.published}
            onClick={() => saveAlbum({ published: !album.published })}
          >
            {album.published ? 'Unpublish' : 'Publish'}
          </button>
          <button type="button" className="btn btn-sm" onClick={() => setEditing((v) => !v)}>
            Edit details
          </button>
          {album.published && items.length > 0 && (
            <a className="btn btn-sm" href={`/gallery/${album.slug}`} target="_blank" rel="noopener noreferrer">
              View on site
            </a>
          )}
        </div>
      </div>
      <p className="muted">
        {album.category ? `${album.category} · ` : ''}
        {plural(items.length)} of {maxItems}
        {album.published && items.length === 0 ? ' · Hidden on the website until it has at least one photo.' : ''}
        {!album.published ? ' · Not on the website until you publish it.' : ''}
      </p>
      {editing && (
        <AlbumForm
          album={album}
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            load();
          }}
        />
      )}
      {notice && <p className="form-ok">{notice}</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <div
        className={`album-drop${dropOver ? ' is-over' : ''}`}
        onDragOver={(e) => {
          if (!filesIn(e)) return;
          e.preventDefault();
          setDropOver(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setDropOver(false);
        }}
        onDrop={(e) => {
          if (!filesIn(e)) return;
          e.preventDefault();
          setDropOver(false);
          addFiles(e.dataTransfer.files);
        }}
      >
        {room > 0 ? (
          <>
            <label className="btn btn-primary" htmlFor={inputId}>
              Add photos
            </label>
            <input
              id={inputId}
              className="sr-only"
              type="file"
              multiple
              accept={ACCEPT}
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <span>or drag photos here, up to {BATCH_MAX} at a time</span>
          </>
        ) : (
          <strong>This album is full ({maxItems} photos).</strong>
        )}
        <span className="muted small">JPEG, PNG or WebP. Large photos are compressed automatically.</span>
      </div>

      {queue.length > 0 && (
        <section className="upload-queue" aria-label="Uploads">
          <p className="muted small" role="status">
            {busy
              ? `Uploading ${queue.filter((q) => q.status !== 'failed').length} ${queue.filter((q) => q.status !== 'failed').length === 1 ? 'photo' : 'photos'}... Keep this page open.`
              : `${plural(queue.length)} could not be uploaded. Retry or remove ${queue.length === 1 ? 'it' : 'them'}.`}
          </p>
          <ul className="ph-grid">
            {queue.map((q) => (
              <li key={q.key} className={`ph-card${q.status === 'failed' ? ' is-error' : ''}`}>
                <div className="ph-media">
                  <div className="ph-wait" aria-hidden="true" />
                  {q.status !== 'failed' && (
                    <div className="ph-status">
                      <span>
                        {q.status === 'queued' ? 'Waiting...' : q.status === 'compressing' ? 'Compressing...' : `Uploading ${Math.round((q.progress || 0) * 100)}%`}
                      </span>
                      <span className="ph-bar">
                        <span style={{ width: `${q.status === 'uploading' ? Math.round((q.progress || 0) * 100) : 0}%` }} />
                      </span>
                    </div>
                  )}
                </div>
                <span className="muted small ph-note">
                  {q.name}
                  {q.note ? ` · ${q.note}` : ''}
                </span>
                {q.status === 'failed' && (
                  <>
                    <span className="field-error">{q.error}</span>
                    <div className="ph-actions">
                      <button type="button" className="btn btn-xs btn-primary" onClick={() => retry(q.key)}>
                        Retry
                      </button>
                      <button type="button" className="btn btn-xs" onClick={() => dropEntry(q.key)}>
                        Remove
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {items.length > 0 ? (
        <>
          <div className="bulk-bar">
            <label className="check">
              <input type="checkbox" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(items.map((x) => x._id)))} /> Select all
            </label>
            {selected.size > 0 && (
              <>
                <span className="muted small">{selected.size} selected</span>
                <label className="sr-only" htmlFor="move-target">
                  Move to album
                </label>
                <select id="move-target" className="status-select" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
                  <option value="">Move to album...</option>
                  {albums.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.name} ({a.count})
                    </option>
                  ))}
                </select>
                <button type="button" className="btn btn-xs" disabled={working || !moveTo} onClick={moveSelected}>
                  Move
                </button>
                <button type="button" className="btn btn-xs btn-danger" disabled={working} onClick={() => setAsk({ type: 'bulk' })}>
                  Delete
                </button>
              </>
            )}
            <span className="muted small bulk-hint">Drag photos to change the order.</span>
          </div>
          <ul className="ph-grid album-items">
            {items.map((it, i) => (
              <li
                key={it._id}
                className={`ph-card${dragId === it._id ? ' is-dragging' : ''}${selected.has(it._id) ? ' is-selected' : ''}`}
                draggable
                onDragStart={(e) => {
                  setDragId(it._id);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', it._id);
                }}
                onDragOver={(e) => {
                  if (dragId) e.preventDefault();
                }}
                onDrop={(e) => {
                  if (!dragId) return;
                  e.preventDefault();
                  e.stopPropagation();
                  moveItem(dragId, i);
                  setDragId(null);
                }}
                onDragEnd={() => setDragId(null)}
              >
                <div className="ph-media">
                  {/* type: only photos today; videos (reels) can get their own preview here later */}
                  <img src={assetUrl(it.thumbUrl || it.url)} alt={it.caption || ''} loading="lazy" draggable="false" />
                  {it.type && it.type !== 'photo' && <span className="ph-type">{it.type}</span>}
                  <input
                    type="checkbox"
                    className="ph-check"
                    checked={selected.has(it._id)}
                    onChange={() => toggleSelect(it._id)}
                    aria-label={`Select photo ${i + 1}`}
                  />
                  {it._id === coverId && <span className="ph-cover">{album.autoCover ? 'Cover (auto)' : 'Cover'}</span>}
                  <button type="button" className="ph-x" aria-label={`Delete photo ${i + 1}`} onClick={() => setAsk({ type: 'one', item: it })}>
                    ×
                  </button>
                </div>
                <input
                  className="ph-alt"
                  defaultValue={it.caption || ''}
                  maxLength={200}
                  placeholder="Caption (optional)"
                  aria-label={`Caption of photo ${i + 1}`}
                  onBlur={(e) => saveCaption(it, e.target.value)}
                />
                <div className="ph-actions">
                  <button type="button" className="btn btn-xs btn-icon" aria-label={`Move photo ${i + 1} left`} disabled={i === 0} onClick={() => moveItem(it._id, i - 1)}>
                    ←
                  </button>
                  <button
                    type="button"
                    className="btn btn-xs btn-icon"
                    aria-label={`Move photo ${i + 1} right`}
                    disabled={i === items.length - 1}
                    onClick={() => moveItem(it._id, i + 1)}
                  >
                    →
                  </button>
                  {it._id !== coverId ? (
                    <button type="button" className="btn btn-xs" onClick={() => saveAlbum({ coverItemId: it._id })}>
                      Set as cover
                    </button>
                  ) : (
                    !album.autoCover && (
                      <button type="button" className="btn btn-xs" onClick={() => saveAlbum({ coverItemId: null })}>
                        Auto cover
                      </button>
                    )
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        queue.length === 0 && (
          <section className="clay-card admin-card">
            <p className="muted">No photos yet. Use "Add photos" above.</p>
          </section>
        )
      )}

      {ask && (
        <ConfirmDialog
          title={ask.type === 'one' ? 'Delete this photo?' : `Delete ${plural(selected.size)}?`}
          confirmLabel={ask.type === 'one' ? 'Delete photo' : `Delete ${plural(selected.size)}`}
          busy={working}
          onConfirm={confirmDelete}
          onCancel={() => setAsk(null)}
        >
          <p>
            {ask.type === 'one' || selected.size === 1 ? 'The photo is' : 'The photos are'} removed from the album and from storage. This
            cannot be undone.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
