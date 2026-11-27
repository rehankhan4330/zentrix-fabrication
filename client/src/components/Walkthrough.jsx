import { useEffect, useRef, useState } from 'react';
import { walkthrough } from '../content/site.js';
import { use3DSlot } from '../lib/slot3d.js';
import { trackOnce } from '../lib/track.js';
import Reveal from './Reveal.jsx';
import StagePlaceholder from './StagePlaceholder.jsx';

const DPAD = [
  { key: 'forward', label: 'Walk forward', icon: '▲', cls: 'up' },
  { key: 'strafeL', label: 'Step left', icon: '◀', cls: 'left' },
  { key: 'strafeR', label: 'Step right', icon: '▶', cls: 'right' },
  { key: 'back', label: 'Walk back', icon: '▼', cls: 'down' },
];

export default function Walkthrough() {
  const sectionRef = useRef(null);
  const stageRef = useRef(null);
  const hostRef = useRef(null);
  const walkRef = useRef(null);
  const { run, desktop, start } = use3DSlot('walk', sectionRef, { near: 400 });
  const [status, setStatus] = useState('idle');
  const [shop, setShop] = useState('grocery');
  const shopRef = useRef('grocery');
  const [shutterOpen, setShutterOpen] = useState(false);
  const [spot, setSpot] = useState('outside');
  const [full, setFull] = useState(false);

  useEffect(() => {
    if (!run) {
      setStatus((s) => (s === 'fail' ? s : 'idle'));
      return undefined;
    }
    let disposed = false;
    const stageEl = stageRef.current;
    setStatus('loading');
    import('../three/ShopWalk.js')
      .then(({ ShopWalk }) => {
        if (disposed) return;
        const w = new ShopWalk(hostRef.current, {
          onState: (s) => {
            if ('shutterOpen' in s) setShutterOpen(s.shutterOpen);
            if ('spot' in s) setSpot(s.spot);
          },
          onInteract: () => trackOnce('ViewContent', { content_name: 'Shop walkthrough' }),
        });
        if (shopRef.current !== 'grocery') w.setShop(shopRef.current);
        if (import.meta.env.DEV) window.__zxWalk = w; // dev-only hook for QA scripts
        walkRef.current = w;
        setStatus('ready');
      })
      .catch((err) => {
        console.warn('[3D] walkthrough could not start:', err?.message);
        if (!disposed) setStatus('fail');
      });
    return () => {
      disposed = true;
      if (stageEl && document.fullscreenElement === stageEl) document.exitFullscreen?.().catch(() => {});
      walkRef.current?.dispose();
      walkRef.current = null;
    };
  }, [run]);

  useEffect(() => {
    const onFs = () => {
      const isFull = document.fullscreenElement === stageRef.current;
      setFull(isFull);
      walkRef.current?.setFullscreen(isFull);
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const w = () => walkRef.current;
  const pickShop = (id) => {
    setShop(id);
    shopRef.current = id;
    w()?.setShop(id);
  };
  const toggleFull = () => {
    const el = stageRef.current;
    if (!document.fullscreenElement) el?.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.();
  };
  const hold = (key) => ({
    onPointerDown: (e) => {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      w()?.setMove(key, true);
    },
    onPointerUp: () => w()?.setMove(key, false),
    onPointerCancel: () => w()?.setMove(key, false),
    onPointerLeave: () => w()?.setMove(key, false),
    onKeyDown: (e) => (e.key === 'Enter' || e.key === ' ') && w()?.nudge(key),
  });

  return (
    <section id="walk" className="section section-walk" ref={sectionRef} aria-labelledby="walk-title">
      <div className="wrap">
        <Reveal className="section-head">
          <p className="kicker label-mono">{walkthrough.kicker}</p>
          <h2 id="walk-title" className="section-title steel-text">
            {walkthrough.title}
          </h2>
          <p className="lead">
            {walkthrough.lead} {walkthrough.hint}
          </p>
        </Reveal>

        <div className="walk-card clay-card">
          <div className="walk-top">
            <div className="chip-row" role="group" aria-label="Choose a shop">
              {walkthrough.shops.map((s) => (
                <button key={s.id} type="button" className="btn btn-chip" aria-pressed={shop === s.id} onClick={() => pickShop(s.id)}>
                  {s.label}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-primary btn-sm" aria-pressed={shutterOpen} onClick={() => w()?.toggleShutter()}>
              {shutterOpen ? 'Close shutter' : 'Open shutter'}
            </button>
          </div>

          <div className={`stage stage-walk ${full ? 'is-full' : ''}`} ref={stageRef}>
            <div
              className="stage-canvas"
              ref={hostRef}
              role="img"
              tabIndex={0}
              aria-label={`3D walkthrough of a sample ${shop} shop. ${walkthrough.hint}`}
            />
            {status !== 'ready' && <StagePlaceholder status={status} label="Shop walkthrough" onStart={start} desktop={desktop} />}

            <div className="walk-tools">
              <button type="button" className="btn btn-icon btn-sm" aria-label="Zoom in" onClick={() => w()?.zoom(1)}>
                +
              </button>
              <button type="button" className="btn btn-icon btn-sm" aria-label="Zoom out" onClick={() => w()?.zoom(-1)}>
                −
              </button>
              <button
                type="button"
                className="btn btn-icon btn-sm"
                aria-label={full ? 'Exit full screen' : 'Full screen'}
                aria-pressed={full}
                onClick={toggleFull}
              >
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
                  <path
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    d={full ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'}
                  />
                </svg>
              </button>
            </div>

            <div className="dpad" role="group" aria-label="Walk controls">
              {DPAD.map((d) => (
                <button key={d.key} type="button" className={`btn btn-icon dpad-${d.cls}`} aria-label={d.label} {...hold(d.key)}>
                  <span aria-hidden="true">{d.icon}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="hotspots" role="group" aria-label="Jump to a spot">
            {walkthrough.hotspots.map((h) => (
              <button
                key={h.id}
                type="button"
                className="btn btn-chip btn-xs"
                aria-pressed={spot === h.id}
                onClick={() => w()?.goTo(h.id)}
              >
                {h.label}
              </button>
            ))}
          </div>
          <p className="walk-note">{walkthrough.note}</p>
        </div>
      </div>
    </section>
  );
}
