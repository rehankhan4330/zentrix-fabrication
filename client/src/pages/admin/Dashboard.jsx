import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAdminApi } from './AdminApp.jsx';
import { cap, fmtDate, jobLabel } from './labels.js';

export default function Dashboard() {
  const call = useAdminApi();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    call('/api/admin/stats')
      .then(setData)
      .catch((e) => setError(e.message));
  }, [call]);

  return (
    <>
      <h1 className="admin-h1">Dashboard</h1>
      {error && <p className="form-error">{error}</p>}
      <div className="stat-grid">
        {[
          ['New', data?.new, 'new'],
          ['Contacted', data?.contacted, 'contacted'],
          ['Won this month', data?.wonThisMonth, 'won'],
          ['All enquiries', data?.total, ''],
        ].map(([label, n, status]) => (
          <Link key={label} className="clay-card stat" to={status ? `/admin/enquiries?status=${status}` : '/admin/enquiries'}>
            <span className="stat-n">{n ?? '–'}</span>
            <span className="label-mono">{label}</span>
          </Link>
        ))}
      </div>

      <section className="clay-card admin-card">
        <div className="admin-card-head">
          <h2>Latest enquiries</h2>
          <Link to="/admin/enquiries" className="btn btn-sm">
            View all
          </Link>
        </div>
        {data && data.latest.length === 0 && <p className="muted">No enquiries yet.</p>}
        {data && data.latest.length > 0 && (
          <div className="table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Job</th>
                  <th>Channel</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.latest.map((e) => (
                  <tr key={e._id}>
                    <td>{fmtDate(e.createdAt)}</td>
                    <td>{e.name}</td>
                    <td>
                      <a href={`tel:+91${e.phone}`}>{e.phone}</a>
                    </td>
                    <td>{jobLabel(e.jobType)}</td>
                    <td>{cap(e.channel)}</td>
                    <td>
                      <span className={`status-pill s-${e.status}`}>{cap(e.status)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
