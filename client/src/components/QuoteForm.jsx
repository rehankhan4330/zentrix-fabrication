import { useId, useState } from 'react';
import { quote } from '../content/site.js';
import { useSettings, waHref } from '../hooks/useSettings.jsx';
import { api } from '../lib/api.js';
import { getAttribution } from '../lib/utm.js';
import { track } from '../lib/track.js';
import ContactInfo from './ContactInfo.jsx';
import Reveal from './Reveal.jsx';
import { WhatsAppIcon } from './WhatsAppButton.jsx';

/** Same rules as the server (server/src/validation.js). */
export function normalizePhone(raw) {
  let d = String(raw || '').replace(/[\s\-().]/g, '');
  if (d.startsWith('+91')) d = d.slice(3);
  else if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

function validateForm(f) {
  const e = {};
  if (f.name.trim().length < 2) e.name = 'Please enter your name';
  if (!normalizePhone(f.phone)) e.phone = 'Enter a valid 10-digit mobile number';
  return e;
}

function label(list, id) {
  return list.find((x) => x.id === id)?.label || '';
}

function buildWhatsAppText(f, job) {
  const lines = ['Hello Zentrix Fabrication, I would like a quote.'];
  if (job) lines.push(`Job: ${label(quote.jobs, job)}`);
  if (f.name.trim()) lines.push(`Name: ${f.name.trim()}`);
  if (f.shopType) lines.push(`Shop: ${label(quote.shopTypes, f.shopType)}`);
  return lines.join('\n');
}

/**
 * Short quote form: name, phone, shop type (+ the job chips, preselected on landing pages).
 * City / size / message stay optional on the server, they are just not asked here any more.
 */
export default function QuoteForm({ defaultJob = '', defaultShopType = '', compact = false }) {
  const settings = useSettings();
  const uid = useId();
  const [job, setJob] = useState(defaultJob);
  const [form, setForm] = useState({ name: '', phone: '', shopType: defaultShopType, website: '' });
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [state, setState] = useState('idle'); // idle | sending | done | error
  const [serverError, setServerError] = useState('');

  const id = (n) => `${uid}-${n}`;
  const onChange = (e) => {
    const { name, value } = e.target;
    const next = { ...form, [name]: value };
    setForm(next);
    if (touched[name]) setErrors(validateForm(next));
  };
  const onBlur = (e) => {
    setTouched((t) => ({ ...t, [e.target.name]: true }));
    setErrors(validateForm(form));
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = validateForm(form);
    setErrors(errs);
    setTouched({ name: true, phone: true });
    if (Object.keys(errs).length) {
      document.getElementById(id(Object.keys(errs)[0]))?.focus();
      return;
    }
    setState('sending');
    setServerError('');
    try {
      await api('/api/enquiries', {
        method: 'POST',
        body: { ...form, jobType: job, ...getAttribution() },
      });
      setState('done');
      track('Lead', { content_name: job || 'general' });
    } catch (err) {
      if (err.fields && Object.keys(err.fields).length) setErrors(err.fields);
      setServerError(err.message || 'Could not send. Please try again.');
      setState('error');
    }
  };

  const wa = waHref(settings.whatsappNumber, buildWhatsAppText(form, job));
  const err = (n) =>
    touched[n] && errors[n] ? (
      <span className="field-error" id={id(`${n}-err`)}>
        {errors[n]}
      </span>
    ) : null;
  const aria = (n) => (touched[n] && errors[n] ? { 'aria-invalid': true, 'aria-describedby': id(`${n}-err`) } : {});

  return (
    <section id="quote" className={`section section-quote ${compact ? 'is-compact' : ''}`} aria-labelledby="quote-title">
      <div className="wrap quote-grid">
        <Reveal className="quote-intro">
          {quote.kicker && <p className="kicker label-mono">{quote.kicker}</p>}
          <h2 id="quote-title" className="section-title steel-text">
            {quote.title}
          </h2>
          <p className="lead">{quote.lead}</p>
          <ContactInfo />
        </Reveal>

        <div className="quote-card clay-card">
          {state === 'done' ? (
            <div className="form-success" role="status" aria-live="polite">
              <svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true" focusable="false">
                <circle cx="24" cy="24" r="21" fill="none" stroke="currentColor" strokeWidth="3" />
                <path d="M14 25l7 7 13-15" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <p className="form-success-text">{quote.success}</p>
              {wa && (
                <a
                  className="btn btn-sm"
                  href={wa}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => track('Contact', { method: 'whatsapp', placement: 'quote-success' })}
                >
                  <WhatsAppIcon size={18} /> Also message us on WhatsApp
                </a>
              )}
            </div>
          ) : (
            <form noValidate onSubmit={submit} aria-describedby={serverError ? id('server-err') : undefined}>
              <fieldset className="job-picker">
                <legend className="label-mono">What do you need?</legend>
                <div className="chip-row">
                  {quote.jobs.map((j) => (
                    <button
                      key={j.id}
                      type="button"
                      className="btn btn-chip btn-xs"
                      aria-pressed={job === j.id}
                      onClick={() => setJob(job === j.id ? '' : j.id)}
                    >
                      {j.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="form-grid">
                <div className="field">
                  <label htmlFor={id('name')}>
                    Your name <span className="req" aria-hidden="true">*</span>
                  </label>
                  <input
                    id={id('name')}
                    name="name"
                    autoComplete="name"
                    required
                    maxLength={80}
                    value={form.name}
                    onChange={onChange}
                    onBlur={onBlur}
                    {...aria('name')}
                  />
                  {err('name')}
                </div>
                <div className="field">
                  <label htmlFor={id('phone')}>
                    Mobile number <span className="req" aria-hidden="true">*</span>
                  </label>
                  <input
                    id={id('phone')}
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="10-digit mobile"
                    required
                    maxLength={20}
                    value={form.phone}
                    onChange={onChange}
                    onBlur={onBlur}
                    {...aria('phone')}
                  />
                  {err('phone')}
                </div>
                <div className="field field-full">
                  <label htmlFor={id('shopType')}>Shop type</label>
                  <select id={id('shopType')} name="shopType" value={form.shopType} onChange={onChange}>
                    <option value="">Select</option>
                    {quote.shopTypes.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                {/* Honeypot: hidden from people, bots fill it in. */}
                <div className="hp" aria-hidden="true">
                  <label htmlFor={id('website')}>Leave this empty</label>
                  <input id={id('website')} name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={onChange} />
                </div>
              </div>

              {state === 'error' && serverError && (
                <p className="form-error" role="alert" id={id('server-err')}>
                  {serverError}
                </p>
              )}

              <div className="form-actions">
                <button type="submit" className="btn btn-primary btn-lg" disabled={state === 'sending'}>
                  {state === 'sending' ? 'Sending...' : quote.submit}
                </button>
              </div>
              {wa && (
                <p className="or-wa">
                  <a
                    href={wa}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => track('Contact', { method: 'whatsapp', placement: 'quote-form' })}
                  >
                    <WhatsAppIcon size={18} /> {quote.orWhatsApp}
                  </a>
                </p>
              )}
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
