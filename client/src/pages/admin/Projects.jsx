import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useAdminApi, useAuth } from './AdminApp.jsx';
import { assetUrl } from '../../lib/api.js';
import PhotoUploader, { discardFresh, isBusy, toItems, toPayload } from './PhotoUploader.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import { ACCEPT, PLACEHOLDER_TITLE, isPickable, nextUntitledNumber, preparePhoto, uploadPhoto } from './photoUpload.js';

const EMPTY = { title: '', category: '', description: '', published: true };
const BULK_MAX = 50;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function Projects() {
  const call = useAdminApi();
  const { expired } = useAuth();
  const bulkInputId = useId();
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | project
  const [confirmId, setConfirmId] = useState('');
  const [selected, setSelected] = useState(() => new Set());
  const [askDelete, setAskDelete] = useState(false);
  const [working, setWorking] = useState(false);
  const [bulk, setBulk] = useState(null); // bulk add progress

  const load = useCallback(async () => {
    try {
      const d = await call('/api/admin/projects');
      setItems(d.items);
      setSelected((s) => new Set([...s].filter((id) => d.items.some((p) => p._id === id))));
    } catch (e) {
      setError(e.message);
    }
  }, [call]);
  useEffect(() => {
    load();
  }, [load]);

  const togglePublish = async (p) => {
    setError('');
    try {
      await call(`/api/admin/projects/${p._id}`, { method: 'PUT', body: { published: !p.published } });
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
      await call('/api/admin/projects/reorder', { method: 'PATCH', body: { ids: next.map((x) => x._id) } });
    } catch (e) {
      setError(e.message);
      load();
    }
  };
  const remove = async (id) => {
    try {
      await call(`/api/admin/projects/${id}`, { method: 'DELETE' });
      setConfirmId('');
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  const toggleSelect = (id) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const allSelected = items.length > 0 && selected.size === items.length;

  const runBulk = async (action) => {
    setError('');
    setNotice('');
    setWorking(true);
    try {
      const r = await call('/api/admin/projects/bulk', { method: 'POST', body: { action, ids: [...selected] } });
      if (action === 'delete') setNotice(`Deleted ${plural(r.deleted, 'project')}.`);
      else if (action === 'publish')
        setNotice(
          `Published ${plural(r.updated, 'project')}.` +
            (r.skipped ? ` ${plural(r.skipped, 'project')} skipped: give them a real title first (they still say "Untitled project").` : '')
        );
      else setNotice(`Unpublished ${plural(r.updated, 'project')}.`);
      setAskDelete(false);
      setSelected(new Set());
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setWorking(false);
    }
  };

  /** One draft (unpublished) project per photo, titled "Untitled project N". */
  const bulkAdd = async (fileList) => {
    const all = Array.from(fileList || []);
    const files = all.filter(isPickable).slice(0, BULK_MAX);
    const skipped = all.length - files.length;
    if (!files.length) return setError('Please choose JPEG, PNG or WebP photos.');
    setError('');
    setNotice('');
    let n = nextUntitledNumber(items);
    const errors = [];
    let created = 0;
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      setBulk({ total: files.length, index: i + 1, name: f.name, stage: 'Compressing...', progress: 0 });
      try {
        const prepared = await preparePhoto(f);
        setBulk((b) => ({ ...b, stage: 'Uploading', note: prepared.note }));
        const img = await uploadPhoto(prepared.file, (p) => setBulk((b) => ({ ...b, progress: p })));
        await call('/api/admin/projects', {
          method: 'POST',
          body: { title: `Untitled project ${n}`, published: false, images: [{ url: img.url, thumbUrl: img.thumbUrl, width: img.width, height: img.height }] },
        });
        n += 1;
        created += 1;
      } catch (e) {
        if (e.status === 401) {
          expired();
          return;
        }
        errors.push(`${f.name}: ${e.message}`);
      }
    }
    setBulk(null);
    const extra = skipped ? ` ${plural(skipped, 'file')} skipped (not a photo, or over ${BULK_MAX} at once).` : '';
    setNotice(
      created
        ? `Created ${plural(created, 'draft project')}. Open each one with Edit to add a title, category and description, then publish.${extra}`
        : `No projects created.${extra}`
    );
    if (errors.length) setError(errors.join(' '));
    load();
  };

  const busy = working || bulk !== null;

  return (
    <>
      <div className="admin-head-row">
        <h1 className="admin-h1">Projects</h1>
        <div className="row-actions">
          <label className={`btn btn-sm${busy ? ' is-disabled' : ''}`} htmlFor={bulkInputId}>
            Bulk add projects
          </label>
          <input
            id={bulkInputId}
            className="sr-only"
            type="file"
            multiple
            accept={ACCEPT}
            disabled={busy}
            onChange={(e) => {
              bulkAdd(e.target.files);
              e.target.value = '';
            }}
          />
          <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => setEditing('new')}>
            Add project
          </button>
        </div>
      </div>
      <p className="muted">
        Published projects appear in the "Our work" section of the website. The section stays hidden until at least one
        project is published. <strong>Bulk add projects</strong> creates one draft per photo.
      </p>
      {bulk && (
        <section className="clay-card admin-card bulk-progress" role="status">
          <strong>
            Adding photo {bulk.index} of {bulk.total}
          </strong>
          <span className="muted small">
            {bulk.name}: {bulk.stage === 'Uploading' ? `Uploading ${Math.round(bulk.progress * 100)}%` : bulk.stage}
            {bulk.note ? ` (${bulk.note})` : ''}
          </span>
          <span className="ph-bar">
            <span style={{ width: `${Math.round(((bulk.index - 1 + (bulk.stage === 'Uploading' ? bulk.progress : 0)) / bulk.total) * 100)}%` }} />
          </span>
        </section>
      )}
      {notice && <p className="form-ok">{notice}</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {editing && (
        <ProjectForm
          key={editing === 'new' ? 'new' : editing._id}
          project={editing === 'new' ? null : editing}
          onCancel={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}

      {items.length === 0 ? (
        <section className="clay-card admin-card">
          <p className="muted">No projects yet. Add your first photos of a finished job.</p>
        </section>
      ) : (
        <>
          <div className="bulk-bar">
            <label className="check">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={() => setSelected(allSelected ? new Set() : new Set(items.map((p) => p._id)))}
              />{' '}
              Select all
            </label>
            {selected.size > 0 && (
              <>
                <span className="muted small">{selected.size} selected</span>
                <button type="button" className="btn btn-xs" disabled={busy} onClick={() => runBulk('publish')}>
                  Publish
                </button>
                <button type="button" className="btn btn-xs" disabled={busy} onClick={() => runBulk('unpublish')}>
                  Unpublish
                </button>
                <button type="button" className="btn btn-xs btn-danger" disabled={busy} onClick={() => setAskDelete(true)}>
                  Delete
                </button>
              </>
            )}
          </div>
          <ul className="project-admin-list">
            {items.map((p, i) => {
              const cover = p.images?.[0];
              const placeholder = PLACEHOLDER_TITLE.test(p.title);
              return (
                <li key={p._id} className={`clay-card project-admin${selected.has(p._id) ? ' is-selected' : ''}`}>
                  <input
                    type="checkbox"
                    className="pa-check"
                    checked={selected.has(p._id)}
                    onChange={() => toggleSelect(p._id)}
                    aria-label={`Select ${p.title}`}
                  />
                  {cover ? (
                    <img src={assetUrl(cover.thumbUrl || cover.url)} alt={p.title} loading="lazy" width="160" height="120" />
                  ) : (
                    <div className="pf-empty pa-noimg">No photo</div>
                  )}
                  <div className="pa-body">
                    <strong>{p.title}</strong>
                    {p.category && <span className="label-mono">{p.category}</span>}
                    {p.description && <p className="cell-sub">{p.description}</p>}
                    <span className="pa-tags">
                      <span className={`status-pill ${p.published ? 's-won' : 's-lost'}`}>{p.published ? 'Published' : 'Draft'}</span>
                      <span className="status-pill">{plural(p.images?.length || 0, 'photo')}</span>
                      {placeholder && <span className="status-pill s-new">Needs a title</span>}
                    </span>
                  </div>
                  <div className="pa-actions">
                    <button type="button" className="btn btn-xs btn-icon" aria-label={`Move ${p.title} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn btn-xs btn-icon"
                      aria-label={`Move ${p.title} down`}
                      disabled={i === items.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      ↓
                    </button>
                    <button type="button" className="btn btn-xs" aria-pressed={p.published} onClick={() => togglePublish(p)}>
                      {p.published ? 'Unpublish' : 'Publish'}
                    </button>
                    <button type="button" className="btn btn-xs" onClick={() => setEditing(p)}>
                      Edit
                    </button>
                    {confirmId === p._id ? (
                      <>
                        <button type="button" className="btn btn-xs btn-danger" onClick={() => remove(p._id)}>
                          Confirm delete
                        </button>
                        <button type="button" className="btn btn-xs" onClick={() => setConfirmId('')}>
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button type="button" className="btn btn-xs" onClick={() => setConfirmId(p._id)}>
                        Delete
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {askDelete && (
        <ConfirmDialog
          title={`Delete ${plural(selected.size, 'project')}?`}
          confirmLabel={`Delete ${plural(selected.size, 'project')}`}
          busy={working}
          onConfirm={() => runBulk('delete')}
          onCancel={() => setAskDelete(false)}
        >
          <p>The selected projects and all their photos will be deleted. This cannot be undone.</p>
        </ConfirmDialog>
      )}
    </>
  );
}

function ProjectForm({ project, onCancel, onSaved }) {
  const call = useAdminApi();
  const formRef = useRef(null);
  const [f, setF] = useState(project ? { ...EMPTY, ...project } : EMPTY);
  const [photos, setPhotos] = useState(() => toItems(project?.images));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const uploading = isBusy(photos);

  useEffect(() => {
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (uploading) return;
    const errs = {};
    const title = f.title.trim();
    if (title.length < 2) errs.title = 'Title is required';
    else if (f.published && PLACEHOLDER_TITLE.test(title)) errs.title = 'Give this project a real title before publishing';
    if (photos.some((p) => p.status === 'error')) errs.images = 'Remove the photos that could not be uploaded first.';
    else if (!toPayload(photos).length) errs.images = 'Add at least one photo';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      await call(project ? `/api/admin/projects/${project._id}` : '/api/admin/projects', {
        method: project ? 'PUT' : 'POST',
        body: {
          title,
          category: f.category.trim(),
          description: f.description.trim(),
          published: f.published,
          images: toPayload(photos),
        },
      });
      onSaved();
    } catch (err) {
      setErrors({ ...(err.fields || {}), _: err.message });
    } finally {
      setSaving(false);
    }
  };

  const cancel = () => {
    discardFresh(photos);
    onCancel();
  };

  return (
    <form ref={formRef} className="clay-card admin-card project-form" onSubmit={submit}>
      <h2>{project ? 'Edit project' : 'Add project'}</h2>
      <div className="pf-fields pf-top">
        <div className="field">
          <label htmlFor="pf-title">Title *</label>
          <input id="pf-title" maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          {errors.title && <span className="field-error">{errors.title}</span>}
        </div>
        <div className="field">
          <label htmlFor="pf-cat">Category</label>
          <input id="pf-cat" list="pf-cats" maxLength={60} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
          <datalist id="pf-cats">
            {['Shop racks', 'Display counter', 'Cash counter', 'Glass work', 'Window grills', 'Steel fabrication'].map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <div className="field pf-wide">
          <label htmlFor="pf-desc">Description</label>
          <textarea id="pf-desc" rows={3} maxLength={600} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </div>
      </div>

      <fieldset className="pf-photos">
        <legend>Photos *</legend>
        <PhotoUploader items={photos} setItems={setPhotos} />
        {errors.images && <span className="field-error">{errors.images}</span>}
      </fieldset>

      <label className="check">
        <input type="checkbox" checked={f.published} onChange={(e) => setF({ ...f, published: e.target.checked })} /> Published
      </label>
      {errors._ && (
        <p className="form-error" role="alert">
          {errors._}
        </p>
      )}
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={saving || uploading}>
          {saving ? 'Saving...' : uploading ? 'Uploading photos...' : 'Save'}
        </button>
        <button type="button" className="btn" onClick={cancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
