import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAdminApi } from './AdminApp.jsx';
import { downloadUrl } from '../../lib/api.js';
import { quote } from '../../content/site.js';
import { CHANNELS, STATUSES, cap, fmtDate, jobLabel, shopLabel, telLink, waLink } from './labels.js';

const FILTER_KEYS = ['status', 'channel', 'jobType', 'from', 'to', 'q'];

export default function Enquiries() {
  const call = useAdminApi();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState({ items: [], total: 0, page: 1, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [drawer, setDrawer] = useState(null);
  const [confirmId, setConfirmId] = useState('');
  const [qInput, setQInput] = useState(params.get('q') || '');

  const filters = useMemo(() => {
    const f = {};
    for (const k of FILTER_KEYS) if (params.get(k)) f[k] = params.get(k);
    return f;
  }, [params]);
  const page = Number(params.get('page')) || 1;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({ ...filters, page: String(page), limit: '20' });
      setData(await call(`/api/admin/enquiries?${qs}`));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [call, filters, page]);

  useEffect(() => {
    load();
  }, [load]);

  // debounce search box
  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get('q') || '') !== qInput) setFilter('q', qInput);
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qInput]);

  function setFilter(k, v) {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    next.delete('page');
    setParams(next, { replace: true });
  }
  const goPage = (p) => {
    const next = new URLSearchParams(params);
    next.set('page', String(p));
    setParams(next);
  };

  const update = async (id, body) => {
    try {
      const doc = await call(`/api/admin/enquiries/${id}`, { method: 'PATCH', body });
      setData((d) => ({ ...d, items: d.items.map((x) => (x._id === id ? doc : x)) }));
      return doc;
    } catch (e) {
      setError(e.message);
      return null;
    }
  };
  const remove = async (id) => {
    try {
      await call(`/api/admin/enquiries/${id}`, { method: 'DELETE' });
      setConfirmId('');
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  const exportHref = downloadUrl(`/api/admin/enquiries/export.csv?${new URLSearchParams(filters)}`);

  return (
    <>
      <div className="admin-head-row">
        <h1 className="admin-h1">Enquiries</h1>
        <a className="btn btn-sm" href={exportHref} download>
          Export CSV
        </a>
      </div>

      <div className="clay-card admin-card filters">
        <div className="field">
          <label htmlFor="f-q">Search</label>
          <input id="f-q" type="search" placeholder="Name, phone, city, message" value={qInput} onChange={(e) => setQInput(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="f-status">Status</label>
          <select id="f-status" value={filters.status || ''} onChange={(e) => setFilter('status', e.target.value)}>
            <option value="">All</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {cap(s)}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="f-channel">Channel</label>
          <select id="f-channel" value={filters.channel || ''} onChange={(e) => setFilter('channel', e.target.value)}>
            <option value="">All</option>
            {CHANNELS.map((s) => (
              <option key={s} value={s}>
                {cap(s)}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="f-job">Job</label>
          <select id="f-job" value={filters.jobType || ''} onChange={(e) => setFilter('jobType', e.target.value)}>
            <option value="">All</option>
            {quote.jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="f-from">From</label>
          <input id="f-from" type="date" value={filters.from || ''} onChange={(e) => setFilter('from', e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="f-to">To</label>
          <input id="f-to" type="date" value={filters.to || ''} onChange={(e) => setFilter('to', e.target.value)} />
        </div>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <section className="clay-card admin-card">
        <p className="muted" aria-live="polite">
          {loading ? 'Loading...' : `${data.total} enquir${data.total === 1 ? 'y' : 'ies'}`}
        </p>
        {data.items.length > 0 && (
          <div className="table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Job / shop</th>
                  <th>City / size</th>
                  <th>Channel</th>
                  <th>Status</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((e) => (
                  <tr key={e._id}>
                    <td className="nowrap">{fmtDate(e.createdAt)}</td>
                    <td>
                      <strong>{e.name}</strong>
                      {e.message && <div className="cell-sub">{e.message.slice(0, 80)}{e.message.length > 80 ? '…' : ''}</div>}
                    </td>
                    <td className="nowrap">
                      {e.phone}
                      <div className="quick-links">
                        <a href={telLink(e.phone)} aria-label={`Call ${e.name}`}>
                          Call
                        </a>
                        <a href={waLink(e.phone)} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${e.name}`}>
                          WhatsApp
                        </a>
                      </div>
                    </td>
                    <td>
                      {jobLabel(e.jobType)}
                      <div className="cell-sub">{shopLabel(e.shopType)}</div>
                    </td>
                    <td>
                      {e.city || '-'}
                      {e.size && <div className="cell-sub">{e.size}</div>}
                    </td>
                    <td>
                      {cap(e.channel)}
                      {e.utmCampaign && <div className="cell-sub">{e.utmCampaign}</div>}
                    </td>
                    <td>
                      <label className="sr-only" htmlFor={`st-${e._id}`}>
                        Status for {e.name}
                      </label>
                      <select
                        id={`st-${e._id}`}
                        className={`status-select s-${e.status}`}
                        value={e.status}
                        onChange={(ev) => update(e._id, { status: ev.target.value })}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {cap(s)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="nowrap row-actions">
                      <button type="button" className="btn btn-xs" onClick={() => setDrawer(e)}>
                        Notes{e.notes ? ' •' : ''}
                      </button>
                      {confirmId === e._id ? (
                        <span className="confirm">
                          <button type="button" className="btn btn-xs btn-danger" onClick={() => remove(e._id)}>
                            Delete
                          </button>
                          <button type="button" className="btn btn-xs" onClick={() => setConfirmId('')}>
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button type="button" className="btn btn-xs" aria-label={`Delete enquiry from ${e.name}`} onClick={() => setConfirmId(e._id)}>
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data.pages > 1 && (
          <nav className="pager" aria-label="Pages">
            <button type="button" className="btn btn-xs" disabled={page <= 1} onClick={() => goPage(page - 1)}>
              Previous
            </button>
            <span className="label-mono">
              Page {data.page} of {data.pages}
            </span>
            <button type="button" className="btn btn-xs" disabled={page >= data.pages} onClick={() => goPage(page + 1)}>
              Next
            </button>
          </nav>
        )}
      </section>

      {drawer && (
        <NotesDrawer
          enquiry={drawer}
          onClose={() => setDrawer(null)}
          onSave={async (notes) => {
            const doc = await update(drawer._id, { notes });
            if (doc) setDrawer(null);
          }}
        />
      )}
    </>
  );
}

function NotesDrawer({ enquiry: e, onClose, onSave }) {
  const [notes, setNotes] = useState(e.notes || '');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const onKey = (ev) => ev.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  const rows = [
    ['Phone', e.phone],
    ['Job', jobLabel(e.jobType)],
    ['Shop type', shopLabel(e.shopType)],
    ['City / area', e.city],
    ['Size', e.size],
    ['Message', e.message],
    ['Channel', cap(e.channel)],
    ['utm_source', e.utmSource],
    ['utm_medium', e.utmMedium],
    ['utm_campaign', e.utmCampaign],
    ['utm_content', e.utmContent],
    ['utm_term', e.utmTerm],
    ['Landing page', e.landingPath],
    ['Referrer', e.referrer],
    ['Received', fmtDate(e.createdAt)],
  ].filter(([, v]) => v);
  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title" onClick={(ev) => ev.stopPropagation()}>
        <div className="admin-card-head">
          <h2 id="drawer-title">{e.name}</h2>
          <button type="button" className="btn btn-icon btn-sm" aria-label="Close" onClick={onClose} autoFocus>
            ×
          </button>
        </div>
        <dl className="detail-list">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt className="label-mono">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <div className="field">
          <label htmlFor="notes">Notes (only visible here)</label>
          <textarea id="notes" rows={6} maxLength={4000} value={notes} onChange={(ev) => setNotes(ev.target.value)} />
        </div>
        <div className="form-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await onSave(notes);
              setBusy(false);
            }}
          >
            {busy ? 'Saving...' : 'Save notes'}
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
        </div>
      </aside>
    </div>
  );
}
