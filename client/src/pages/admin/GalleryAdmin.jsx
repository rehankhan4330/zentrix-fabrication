import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAdminApi } from './AdminApp.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import { assetUrl } from '../../lib/api.js';

const plural = (n, w = 'photo') => `${n} ${w}${n === 1 ? '' : 's'}`;
const CATEGORIES = ['Shop racks', 'Display counter', 'Cash counter', 'Glass work', 'Window grills', 'Steel fabrication'];

/** Create / edit an album's details (name, category, description). */
export function AlbumForm({ album, onCancel, onSaved }) {
  const call = useAdminApi();
  const ref = useRef(null);
  const [f, setF] = useState({ name: album?.name || '', category: album?.category || '', description: album?.description || '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    ref.current?.querySelector('input')?.focus();
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (f.name.trim().length < 2) return setErrors({ name: 'Album name is required' });
    setSaving(true);
    try {
      const body = { name: f.name.trim(), category: f.category.trim(), description: f.description.trim() };
      const saved = await call(album ? `/api/admin/albums/${album._id}` : '/api/admin/albums', { method: album ? 'PUT' : 'POST', body });
      onSaved(saved);
    } catch (err) {
      setErrors({ ...(err.fields || {}), _: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form ref={ref} className="clay-card admin-card album-form" onSubmit={submit}>
      <h2>{album ? 'Edit album' : 'New album'}</h2>
      <div className="pf-fields pf-top">
        <div className="field">
          <label htmlFor="al-name">Album name *</label>
          <input id="al-name" maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Racks" />
          {errors.name && <span className="field-error">{errors.name}</span>}
        </div>
        <div className="field">
          <label htmlFor="al-cat">Category label</label>
          <input id="al-cat" list="al-cats" maxLength={60} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
          <datalist id="al-cats">
            {CATEGORIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <div className="field pf-wide">
          <label htmlFor="al-desc">Description</label>
          <textarea id="al-desc" rows={2} maxLength={600} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </div>
      </div>
      {errors._ && (
        <p className="form-error" role="alert">
          {errors._}
        </p>
      )}
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Saving...' : album ? 'Save' : 'Create album'}
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** Admin > Gallery: list of albums. */
export default function GalleryAdmin() {
  const call = useAdminApi();
  const [items, setItems] = useState([]);
  const [maxItems, setMaxItems] = useState(300);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | album
  const [askDelete, setAskDelete] = useState(null);
  const [working, setWorking] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await call('/api/admin/albums');
      setItems(d.items);
      setMaxItems(d.maxItems);
    } catch (e) {
      setError(e.message);
    }
  }, [call]);
  useEffect(() => {
    load();
  }, [load]);

  const togglePublish = async (a) => {
    setError('');
    try {
      await call(`/api/admin/albums/${a._id}`, { method: 'PUT', body: { published: !a.published } });
      load();
    } catch (e) {
      setError(e.message);
    }
  };
  const move = async (i, dir) => {
    const next = items.slice();
    const j = i + dir;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setItems(next);
    try {
      await call('/api/admin/albums/reorder', { method: 'PATCH', body: { ids: next.map((x) => x._id) } });
    } catch (e) {
      setError(e.message);
      load();
    }
  };
  const remove = async () => {
    setWorking(true);
    try {
      await call(`/api/admin/albums/${askDelete._id}`, { method: 'DELETE' });
      setAskDelete(null);
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setWorking(false);
    }
  };

  return (
    <>
      <div className="admin-head-row">
        <h1 className="admin-h1">Gallery</h1>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setEditing('new')}>
          New album
        </button>
      </div>
      <p className="muted">
        Albums appear in the "Gallery" section of the website when they are published <strong>and</strong> have at least one photo.
        Open an album to add photos (up to {maxItems} per album).
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {editing && (
        <AlbumForm
          key={editing === 'new' ? 'new' : editing._id}
          album={editing === 'new' ? null : editing}
          onCancel={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}

      {items.length === 0 ? (
        <section className="clay-card admin-card">
          <p className="muted">No albums yet. Create one with "New album".</p>
        </section>
      ) : (
        <ul className="album-admin-grid">
          {items.map((a, i) => (
            <li key={a._id} className="clay-card album-admin">
              <Link to={`/admin/gallery/${a._id}`} className="aa-cover" aria-label={`Open album ${a.name}`}>
                {a.cover ? (
                  <img src={assetUrl(a.cover.thumbUrl || a.cover.url)} alt="" loading="lazy" width="320" height="240" />
                ) : (
                  <span className="pf-empty aa-empty">No photos yet</span>
                )}
              </Link>
              <div className="aa-body">
                <strong className="aa-name">{a.name}</strong>
                {a.category && <span className="label-mono">{a.category}</span>}
                <span className="pa-tags">
                  <span className={`status-pill ${a.published ? 's-won' : 's-lost'}`}>{a.published ? 'Published' : 'Draft'}</span>
                  <span className="status-pill">{plural(a.count)}</span>
                  {a.published && a.count === 0 && <span className="status-pill s-new">Hidden: no photos</span>}
                </span>
              </div>
              <div className="pa-actions aa-actions">
                <Link className="btn btn-xs btn-primary" to={`/admin/gallery/${a._id}`}>
                  Open
                </Link>
                <button type="button" className="btn btn-xs" aria-pressed={a.published} onClick={() => togglePublish(a)}>
                  {a.published ? 'Unpublish' : 'Publish'}
                </button>
                <button type="button" className="btn btn-xs" onClick={() => setEditing(a)}>
                  Edit
                </button>
                <button type="button" className="btn btn-xs btn-icon" aria-label={`Move ${a.name} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button
                  type="button"
                  className="btn btn-xs btn-icon"
                  aria-label={`Move ${a.name} down`}
                  disabled={i === items.length - 1}
                  onClick={() => move(i, 1)}
                >
                  ↓
                </button>
                <button type="button" className="btn btn-xs" onClick={() => setAskDelete(a)}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {askDelete && (
        <ConfirmDialog
          title={`Delete album "${askDelete.name}"?`}
          confirmLabel="Delete album"
          busy={working}
          onConfirm={remove}
          onCancel={() => setAskDelete(null)}
        >
          <p>
            {askDelete.count
              ? `All ${plural(askDelete.count)} in this album will also be deleted from storage.`
              : 'The album is empty.'}{' '}
            This cannot be undone.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
