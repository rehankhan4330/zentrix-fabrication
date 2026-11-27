import { useEffect, useId, useRef, useState } from 'react';
import { configurator, quote } from '../content/site.js';
import { FINISHES, POWDER_COLORS } from '../three/finishes.js';
import { use3DSlot } from '../lib/slot3d.js';
import { useViewerState, viewerStore } from '../lib/viewerStore.js';
import { useSettings, waHref } from '../hooks/useSettings.jsx';
import { api } from '../lib/api.js';
import { getAttribution } from '../lib/utm.js';
import { track, trackOnce } from '../lib/track.js';
import { normalizePhone } from './QuoteForm.jsx';
import Reveal from './Reveal.jsx';
import StagePlaceholder from './StagePlaceholder.jsx';
import { WhatsAppIcon } from './WhatsAppButton.jsx';

const FINISH_TEXT = {
  stainless: 'stainless steel',
  aluminium: 'aluminium',
  mild: 'mild steel',
  gi: 'galvanised (GI)',
};

/** Plain-English one-liner, e.g. "Medical store rack, 8 ft, 5 shelves, powder-coated (Black)". No prices. */
export function rackSummary({ shop, lengthFt, shelves, finish, powder }) {
  const s = configurator.shops.find((x) => x.id === shop) || configurator.shops[0];
  const f = finish === 'powder' ? `powder-coated (${powder})` : FINISH_TEXT[finish] || FINISHES[finish]?.label || '';
  return `${s.name} rack, ${lengthFt} ft, ${shelves} shelves${f ? `, ${f}` : ''}`;
}

function whenIdle(fn) {
  if ('requestIdleCallback' in window) {
    const id = window.requestIdleCallback(fn, { timeout: 1500 });
    return () => window.cancelIdleCallback(id);
  }
  const t = setTimeout(fn, 300);
  return () => clearTimeout(t);
}

/** "Design your rack": build a rack in 3D and send the exact design by WhatsApp or as an enquiry. */
export default function RackConfigurator() {
  const sectionRef = useRef(null);
  const hostRef = useRef(null);
  const viewerRef = useRef(null);
  const uid = useId();
  const id = (n) => `${uid}-${n}`;
  const settings = useSettings();
  const { run, desktop, start } = use3DSlot('config', sectionRef, { near: 400 });
  const [status, setStatus] = useState('idle'); // idle | loading | ready | fail
  const st = useViewerState(); // finish + powder colour are shared with the other viewers

  const [shop, setShop] = useState(configurator.shops[0].id);
  const [lengthFt, setLengthFt] = useState(configurator.length.initial);
  const [shelves, setShelves] = useState(configurator.shops[0].shelves);

  // 3D rebuild is debounced (~150 ms) while sliders move
  const [cfg3d, setCfg3d] = useState({ shop, lengthFt, shelves, finish: st.finish, powder: st.powder });
  const cfgRef = useRef(cfg3d);
  cfgRef.current = cfg3d;
  useEffect(() => {
    const t = setTimeout(() => setCfg3d({ shop, lengthFt, shelves, finish: st.finish, powder: st.powder }), 150);
    return () => clearTimeout(t);
  }, [shop, lengthFt, shelves, st.finish, st.powder]);

  useEffect(() => {
    if (!run) {
      setStatus((s) => (s === 'fail' ? s : 'idle'));
      return undefined;
    }
    let disposed = false;
    const go = async () => {
      setStatus('loading');
      try {
        const { ConfiguratorViewer } = await import('../three/ConfiguratorViewer.js');
        if (disposed) return;
        const v = new ConfiguratorViewer(hostRef.current, {
          onInteract: () => trackOnce('ViewContent', { content_name: 'Rack configurator' }),
        });
        v.apply(cfgRef.current);
        viewerRef.current = v;
        setStatus('ready');
      } catch (err) {
        console.warn('[3D] configurator could not start:', err?.message);
        if (!disposed) setStatus('fail');
      }
    };
    const cancelIdle = desktop ? whenIdle(go) : (go(), () => {});
    return () => {
      disposed = true;
      cancelIdle();
      viewerRef.current?.dispose();
      viewerRef.current = null;
    };
  }, [run, desktop]);

  useEffect(() => {
    viewerRef.current?.apply(cfg3d);
  }, [cfg3d, status]);

  const summary = rackSummary({ shop, lengthFt, shelves, finish: st.finish, powder: st.powder });
  const shopInfo = configurator.shops.find((x) => x.id === shop);
  const wa = waHref(settings.whatsappNumber, `Hello Zentrix Fabrication, I would like a quote for this rack: ${summary}.`);

  /* ---------- "Request a call" mini form ---------- */
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', website: '' });
  const [errors, setErrors] = useState({});
  const [state, setState] = useState('idle'); // idle | sending | done | error
  const [serverError, setServerError] = useState('');
  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const send = async (e) => {
    e.preventDefault();
    const errs = {};
    if (form.name.trim().length < 2) errs.name = 'Please enter your name';
    if (!normalizePhone(form.phone)) errs.phone = 'Enter a valid 10-digit mobile number';
    setErrors(errs);
    if (Object.keys(errs).length) {
      document.getElementById(id(Object.keys(errs)[0]))?.focus();
      return;
    }
    setState('sending');
    setServerError('');
    try {
      await api('/api/enquiries', {
        method: 'POST',
        body: {
          ...form,
          jobType: 'shop-racks',
          shopType: shopInfo.shopType,
          message: `Rack design: ${summary}`,
          ...getAttribution(),
        },
      });
      setState('done');
      track('Lead', { content_name: 'shop-racks', placement: 'configurator' });
    } catch (err) {
      if (err.fields && Object.keys(err.fields).length) setErrors(err.fields);
      setServerError(err.message || 'Could not send. Please try again.');
      setState('error');
    }
  };

  const pickShop = (s) => {
    setShop(s.id);
    setShelves(s.shelves);
  };

  return (
    <section id="design" className="section section-design" ref={sectionRef} aria-labelledby="design-title">
      <div className="wrap">
        <Reveal className="section-head">
          <p className="kicker label-mono">{configurator.kicker}</p>
          <h2 id="design-title" className="section-title steel-text">
            {configurator.title}
          </h2>
          <p className="lead">{configurator.lead}</p>
        </Reveal>

        <div className="config-grid">
          <div className="viewer clay-card">
            <div className="stage stage-hero">
              <div className="stage-canvas" ref={hostRef} role="img" aria-label={`3D model: ${summary}. Drag to rotate.`} />
              {status !== 'ready' && <StagePlaceholder status={status} label="Your rack" onStart={start} desktop={desktop} />}
              <span className="stage-hint label-mono" aria-hidden="true">
                Drag to rotate
              </span>
            </div>
          </div>

          <div className="config-panel clay-card">
            <fieldset className="cfg-group">
              <legend className="label-mono">Shop type</legend>
              <div className="chip-row">
                {configurator.shops.map((s) => (
                  <button key={s.id} type="button" className="btn btn-chip btn-xs" aria-pressed={shop === s.id} onClick={() => pickShop(s)}>
                    {s.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="cfg-group">
              <label className="cfg-label" htmlFor={id('len')}>
                <span className="label-mono">Length</span>
                <output htmlFor={id('len')}>{lengthFt} ft</output>
              </label>
              <input
                id={id('len')}
                className="range"
                type="range"
                min={configurator.length.min}
                max={configurator.length.max}
                step={configurator.length.step}
                value={lengthFt}
                onChange={(e) => setLengthFt(Number(e.target.value))}
                aria-valuetext={`${lengthFt} feet`}
              />
            </div>

            <div className="cfg-group">
              <label className="cfg-label" htmlFor={id('shelves')}>
                <span className="label-mono">Shelves</span>
                <output htmlFor={id('shelves')}>{shelves}</output>
              </label>
              <input
                id={id('shelves')}
                className="range"
                type="range"
                min={configurator.shelves.min}
                max={configurator.shelves.max}
                step="1"
                value={shelves}
                onChange={(e) => setShelves(Number(e.target.value))}
                aria-valuetext={`${shelves} shelves`}
              />
            </div>

            <fieldset className="cfg-group">
              <legend className="label-mono">Finish</legend>
              <div className="chip-row">
                {configurator.finishes.map((k) => (
                  <button
                    key={k}
                    type="button"
                    className="btn btn-chip btn-xs"
                    aria-pressed={st.finish === k}
                    onClick={() => viewerStore.set({ finish: k })}
                  >
                    {FINISHES[k].short}
                  </button>
                ))}
              </div>
              {st.finish === 'powder' && (
                <div className="dot-row" role="group" aria-label="Powder coat colour">
                  {Object.entries(POWDER_COLORS).map(([name, hex]) => (
                    <button
                      key={name}
                      type="button"
                      className="color-dot"
                      style={{ '--dot': hex }}
                      aria-pressed={st.powder === name}
                      aria-label={`${name} powder coat`}
                      title={name}
                      onClick={() => viewerStore.set({ powder: name })}
                    />
                  ))}
                </div>
              )}
            </fieldset>

            <p className="cfg-summary" aria-live="polite">
              {summary}
            </p>

            {state === 'done' ? (
              <div className="form-success" role="status" aria-live="polite">
                <p className="form-success-text">{quote.success}</p>
              </div>
            ) : (
              <>
                <div className="form-actions">
                  {wa && (
                    <a
                      className="btn btn-lg btn-wa"
                      href={wa}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => track('Contact', { method: 'whatsapp', placement: 'configurator' })}
                    >
                      <WhatsAppIcon size={20} /> {configurator.whatsapp}
                    </a>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary btn-lg"
                    aria-expanded={formOpen}
                    aria-controls={id('form')}
                    onClick={() => setFormOpen((o) => !o)}
                  >
                    {configurator.call}
                  </button>
                </div>
                {formOpen && (
                  <form id={id('form')} className="cfg-form" noValidate onSubmit={send}>
                    <div className="form-grid">
                      <div className="field">
                        <label htmlFor={id('name')}>
                          Your name <span className="req" aria-hidden="true">*</span>
                        </label>
                        <input
                          id={id('name')}
                          name="name"
                          autoComplete="name"
                          maxLength={80}
                          value={form.name}
                          onChange={onChange}
                          aria-invalid={errors.name ? true : undefined}
                          aria-describedby={errors.name ? id('name-err') : undefined}
                        />
                        {errors.name && (
                          <span className="field-error" id={id('name-err')}>
                            {errors.name}
                          </span>
                        )}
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
                          maxLength={20}
                          value={form.phone}
                          onChange={onChange}
                          aria-invalid={errors.phone ? true : undefined}
                          aria-describedby={errors.phone ? id('phone-err') : undefined}
                        />
                        {errors.phone && (
                          <span className="field-error" id={id('phone-err')}>
                            {errors.phone}
                          </span>
                        )}
                      </div>
                      <div className="hp" aria-hidden="true">
                        <label htmlFor={id('website')}>Leave this empty</label>
                        <input id={id('website')} name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={onChange} />
                      </div>
                    </div>
                    {state === 'error' && serverError && (
                      <p className="form-error" role="alert">
                        {serverError}
                      </p>
                    )}
                    <div className="form-actions">
                      <button type="submit" className="btn btn-primary" disabled={state === 'sending'}>
                        {state === 'sending' ? 'Sending...' : 'Send request'}
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
