import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { assetUrl } from '../../lib/api.js';
import { useAuth } from './AdminApp.jsx';
import { ACCEPT, MAX_PHOTOS, PHOTO_HINT, discardUpload, isPickable, preparePhoto, uploadPhoto } from './photoUpload.js';

let seq = 0;
const newKey = () => `new-${++seq}`;
const PENDING = ['queued', 'compressing', 'uploading'];

/** Saved project photos -> editor items. */
export const toItems = (images = []) => images.map((img) => ({ ...img, key: img.url, status: 'done', fresh: false }));
/** Editor items -> API payload (only finished uploads, in order; first = cover). */
export const toPayload = (items) =>
  items
    .filter((i) => i.status === 'done')
    .map(({ url, thumbUrl, alt, width, height }) => ({ url, thumbUrl: thumbUrl || '', alt: (alt || '').trim(), width, height }));
export const isBusy = (items) => items.some((i) => PENDING.includes(i.status));
/** Removes photos uploaded in this form that were never saved (on Cancel). */
export const discardFresh = (items) => items.filter((i) => i.fresh && i.status === 'done').forEach((i) => discardUpload(i.url));

/**
 * Multi-photo editor (same flow as the Ayat Furniture admin): pick or drop up to 10 photos, each is
 * compressed in the browser and uploaded one by one with progress; reorder by drag or arrows; first = cover.
 */
export default function PhotoUploader({ items, setItems, max = MAX_PHOTOS }) {
  const { expired } = useAuth();
  const inputId = useId();
  const latest = useRef(items);
  latest.current = items;
  const queue = useRef([]);
  const running = useRef(false);
  const alive = useRef(true);
  const [msg, setMsg] = useState('');
  const [dragKey, setDragKey] = useState(null);
  const [dropOver, setDropOver] = useState(false);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      latest.current.forEach((i) => i.preview && URL.revokeObjectURL(i.preview));
    };
  }, []);

  const patch = useCallback((key, p) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...p } : i))), [setItems]);
  const present = (key) => latest.current.some((i) => i.key === key);

  const run = async () => {
    if (running.current) return;
    running.current = true;
    while (queue.current.length) {
      const { key, file } = queue.current.shift();
      if (!present(key)) continue;
      try {
        patch(key, { status: 'compressing' });
        const prepared = await preparePhoto(file);
        if (!present(key)) continue;
        patch(key, { status: 'uploading', progress: 0, note: prepared.note, preview: URL.createObjectURL(prepared.file) });
        const img = await uploadPhoto(prepared.file, (p) => patch(key, { progress: p }));
        if (!alive.current || !present(key)) {
          discardUpload(img.url); // removed (or form closed) while uploading
          continue;
        }
        patch(key, { ...img, status: 'done', progress: 1 });
      } catch (err) {
        if (err.status === 401) expired();
        patch(key, { status: 'error', error: err.message });
      }
    }
    running.current = false;
  };

  const addFiles = (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const good = files.filter(isPickable);
    const room = Math.max(0, max - latest.current.length);
    const take = good.slice(0, room);
    const notes = [];
    if (good.length < files.length) notes.push(`${files.length - good.length} file(s) skipped: not a JPEG, PNG or WebP photo.`);
    if (take.length < good.length) notes.push(`Only ${max} photos per project: ${good.length - take.length} not added.`);
    setMsg(notes.join(' '));
    if (!take.length) return;
    const added = take.map((file) => ({ key: newKey(), status: 'queued', name: file.name, alt: '', progress: 0, fresh: true }));
    latest.current = [...latest.current, ...added];
    setItems((list) => [...list, ...added]);
    queue.current.push(...added.map((it, i) => ({ key: it.key, file: take[i] })));
    run();
  };

  const remove = (key) => {
    const it = latest.current.find((i) => i.key === key);
    if (!it) return;
    if (it.fresh && it.status === 'done') discardUpload(it.url); // saved photos are deleted by the server on Save
    if (it.preview) URL.revokeObjectURL(it.preview);
    setMsg('');
    setItems((list) => list.filter((i) => i.key !== key));
  };

  const moveTo = (key, to) =>
    setItems((list) => {
      const from = list.findIndex((i) => i.key === key);
      if (from < 0 || to < 0 || to >= list.length || from === to) return list;
      const next = list.slice();
      const [it] = next.splice(from, 1);
      next.splice(to, 0, it);
      return next;
    });

  const filesIn = (e) => Array.from(e.dataTransfer?.types || []).includes('Files');

  return (
    <div
      className={`ph-drop${dropOver ? ' is-over' : ''}`}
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
      {items.length > 0 && (
        <ul className="ph-grid" aria-label="Project photos. The first photo is the cover.">
          {items.map((it, i) => {
            const src = it.preview || (it.thumbUrl || it.url ? assetUrl(it.thumbUrl || it.url) : '');
            const pending = PENDING.includes(it.status);
            const label =
              it.status === 'queued' ? 'Waiting...' : it.status === 'compressing' ? 'Compressing...' : `Uploading ${Math.round((it.progress || 0) * 100)}%`;
            return (
              <li
                key={it.key}
                className={`ph-card${dragKey === it.key ? ' is-dragging' : ''}${it.status === 'error' ? ' is-error' : ''}`}
                draggable={!pending}
                onDragStart={(e) => {
                  setDragKey(it.key);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', it.key);
                }}
                onDragOver={(e) => {
                  if (dragKey) e.preventDefault();
                }}
                onDrop={(e) => {
                  if (!dragKey) return;
                  e.preventDefault();
                  e.stopPropagation();
                  moveTo(dragKey, i);
                  setDragKey(null);
                }}
                onDragEnd={() => setDragKey(null)}
              >
                <div className="ph-media">
                  {src ? <img src={src} alt="" draggable="false" /> : <div className="ph-wait" aria-hidden="true" />}
                  {i === 0 && it.status === 'done' && <span className="ph-cover">Cover</span>}
                  <button type="button" className="ph-x" aria-label={`Remove photo ${i + 1}`} onClick={() => remove(it.key)}>
                    ×
                  </button>
                  {pending && (
                    <div className="ph-status" role="status">
                      <span>{label}</span>
                      <span className="ph-bar">
                        <span style={{ width: `${it.status === 'uploading' ? Math.round((it.progress || 0) * 100) : 0}%` }} />
                      </span>
                    </div>
                  )}
                </div>
                {it.status === 'error' ? (
                  <span className="field-error">{it.error}</span>
                ) : (
                  <span className="muted small ph-note">
                    {it.status === 'done' ? (it.note ? `Compressed: ${it.note}` : it.width ? `${it.width} × ${it.height} px` : 'Saved') : it.name}
                  </span>
                )}
                {it.status === 'done' && (
                  <>
                    <input
                      className="ph-alt"
                      value={it.alt || ''}
                      maxLength={150}
                      placeholder="Describe this photo (optional)"
                      aria-label={`Description of photo ${i + 1}`}
                      onChange={(e) => patch(it.key, { alt: e.target.value })}
                    />
                    <div className="ph-actions">
                      <button type="button" className="btn btn-xs btn-icon" aria-label={`Move photo ${i + 1} left`} disabled={i === 0} onClick={() => moveTo(it.key, i - 1)}>
                        ←
                      </button>
                      <button
                        type="button"
                        className="btn btn-xs btn-icon"
                        aria-label={`Move photo ${i + 1} right`}
                        disabled={i === items.length - 1}
                        onClick={() => moveTo(it.key, i + 1)}
                      >
                        →
                      </button>
                      {i > 0 && (
                        <button type="button" className="btn btn-xs" onClick={() => moveTo(it.key, 0)}>
                          Make cover
                        </button>
                      )}
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="ph-add">
        {items.length < max && (
          <>
            <label className="btn btn-sm" htmlFor={inputId}>
              {items.length ? 'Add more photos' : 'Choose photos'}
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
            <span className="muted small">or drag photos here</span>
          </>
        )}
        <span className="muted small ph-count">
          {items.length} / {max} photos{items.length > 1 ? ' · the first photo is the cover' : ''}
        </span>
      </div>
      <p className="muted small ph-hint">{PHOTO_HINT}</p>
      {msg && <p className="field-error">{msg}</p>}
    </div>
  );
}
