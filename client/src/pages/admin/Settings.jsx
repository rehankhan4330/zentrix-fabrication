import { useEffect, useState } from 'react';
import { useAdminApi } from './AdminApp.jsx';

const FIELDS = [
  ['phone', 'Phone number (shown with a Call button)', 'tel', 'e.g. +91 98xxxxxxxx'],
  ['whatsappNumber', 'WhatsApp number (digits with country code)', 'tel', 'e.g. 9198xxxxxxxx'],
  ['email', 'E-mail', 'email', ''],
  ['area', 'Area / address', 'text', ''],
  ['workingHours', 'Working hours', 'text', 'e.g. Mon-Sat 10 am - 8 pm'],
  ['mapUrl', 'Google Maps link', 'url', 'https://'],
  ['instagram', 'Instagram link', 'url', 'https://'],
  ['facebook', 'Facebook link', 'url', 'https://'],
  ['indiamartUrl', 'IndiaMART profile link', 'url', 'https://'],
];

export default function Settings() {
  const call = useAdminApi();
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    call('/api/admin/settings')
      .then(setForm)
      .catch((e) => setMsg(e.message));
  }, [call]);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    setErrors({});
    try {
      setForm(await call('/api/admin/settings', { method: 'PUT', body: form }));
      setMsg('Saved. The website shows the new details now.');
    } catch (err) {
      setErrors(err.fields || {});
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (!form) return <p className="muted">{msg || 'Loading...'}</p>;
  return (
    <>
      <h1 className="admin-h1">Settings</h1>
      <p className="muted">
        Empty fields are hidden on the website. The WhatsApp and Call buttons appear only when a number is filled in.
      </p>
      <form className="clay-card admin-card settings-form" onSubmit={save} noValidate>
        <div className="form-grid">
          {FIELDS.map(([k, label, type, ph]) => (
            <div className="field" key={k}>
              <label htmlFor={`s-${k}`}>{label}</label>
              <input
                id={`s-${k}`}
                type={type}
                placeholder={ph}
                value={form[k] || ''}
                onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                aria-invalid={errors[k] ? true : undefined}
                aria-describedby={errors[k] ? `s-${k}-err` : undefined}
              />
              {errors[k] && (
                <span className="field-error" id={`s-${k}-err`}>
                  {errors[k]}
                </span>
              )}
            </div>
          ))}
        </div>
        {msg && (
          <p className={Object.keys(errors).length ? 'form-error' : 'form-ok'} role="status">
            {msg}
          </p>
        )}
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving...' : 'Save settings'}
          </button>
        </div>
      </form>
    </>
  );
}
