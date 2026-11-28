import { useEffect, useRef, useState } from 'react';
import { walkthrough } from '../content/site.js';
import { FINISHES, FINISH_ORDER, POWDER_COLORS } from '../three/finishes.js';
import { hold3D, use3DSlot } from '../lib/slot3d.js';
import { useViewerState, viewerStore } from '../lib/viewerStore.js';
import { trackOnce } from '../lib/track.js';
import { useFullscreen, useIdle } from '../hooks/useFullscreen.js';
import Reveal from './Reveal.jsx';
import StagePlaceholder from './StagePlaceholder.jsx';

const DPAD = [
  { key: 'forward', label: 'Walk forward', icon: '▲', cls: 'up' },
  { key: 'strafeL', label: 'Step left', icon: '◀', cls: 'left' },
  { key: 'strafeR', label: 'Step right', icon: '▶', cls: 'right' },
  { key: 'back', label: 'Walk back', icon: '▼', cls: 'down' },
];

/**
 * Walk-in shop viewer. The whole card (shop tabs + canvas + every control) is the fullscreen
 * target, so nothing is lost in fullscreen; controls sit on top of the canvas and fade after a
 * few seconds without input (the exit button never fades).
 */
export default function Walkthrough() {
  const sectionRef = useRef(null);
  const cardRef = useRef(null);
  const hostRef = useRef(null);
  const walkRef = useRef(null);
  const { run, desktop, start } = use3DSlot('walk', sectionRef, { near: 400 });
  const [status, setStatus] = useState('idle');
  const [shop, setShop] = useState('grocery');
  const shopRef = useRef('grocery');
  const [shutterOpen, setShutterOpen] = useState(false);
  const [spot, setSpot] = useState('outside');
  const fin = useViewerState();

  const fs = useFullscreen(cardRef, { onChange: (on) => walkRef.current?.setFullscreen(on, cardRef.current) });
  const fullRef = useRef(false);
  fullRef.current = fs.full;
  const exitRef = useRef(fs.exit);
  exitRef.current = fs.exit;
  const idle = useIdle(cardRef, fs.full);
  // In full screen the card leaves the page flow: keep its space (no jump, same scroll position on exit)
  // and keep this viewer in the 3D slot even though the configurator section is now "on screen".
  const [holdH, setHoldH] = useState(0);
  useEffect(() => {
    hold3D('walk', fs.full);
    return () => hold3D('walk', false);
  }, [fs.full]);
  const toggleFull = () => {
    if (!fs.full) setHoldH(cardRef.current?.offsetHeight || 0);
    fs.toggle();
  };

  useEffect(() => {
    if (!run) {
      setStatus((s) => (s === 'fail' ? s : 'idle'));
      return undefined;
    }
    let disposed = false;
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
        if (fullRef.current) w.setFullscreen(true, cardRef.current); // started from inside fullscreen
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
      if (fullRef.current) exitRef.current();
      walkRef.current?.dispose();
      walkRef.current = null;
    };
  }, [run]);

  const w = () => walkRef.current;
  /** Switching shops keeps fullscreen; the new shop starts outside the entrance with the shutter closed. */
  const pickShop = (id) => {
    setShop(id);
    shopRef.current = id;
    w()?.setShop(id);
  };
  const hold = (key) => ({
    onPointerDown: (e) => {
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        /* capture not possible: holding still works */
      }
      w()?.setMove(key, true);
    },
    onPointerUp: () => w()?.setMove(key, false),
    onPointerCancel: () => w()?.setMove(key, false),
    onPointerLeave: () => w()?.setMove(key, false),
    onKeyDown: (e) => (e.key === 'Enter' || e.key === ' ') && w()?.nudge(key),
  });

  const cls = ['walk-card', 'clay-card', fs.full && 'is-full', fs.mode === 'pseudo' && 'is-pseudo', idle && 'is-idle'].filter(Boolean).join(' ');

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

        <div className="walk-holder" style={fs.full && holdH ? { minHeight: holdH } : undefined}>
        <div
          ref={cardRef}
          className={cls}
          role={fs.full ? 'dialog' : undefined}
          aria-modal={fs.mode === 'pseudo' ? true : undefined}
          aria-label={fs.full ? 'Shop walkthrough, full screen' : undefined}
        >
          <div className="walk-top fs-fade">
            <div className="chip-row walk-shops" role="group" aria-label="Choose a shop">
              {walkthrough.shops.map((s) => (
                <button key={s.id} type="button" className="btn btn-chip" aria-pressed={shop === s.id} onClick={() => pickShop(s.id)}>
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="walk-view">
            <div className="stage stage-walk">
              <div
                className="stage-canvas"
                ref={hostRef}
                role="img"
                tabIndex={0}
                aria-label={`3D walkthrough of a sample ${shop} shop. ${walkthrough.hint}`}
              />
              {status !== 'ready' && <StagePlaceholder status={status} label="Shop walkthrough" onStart={start} desktop={desktop} />}
            </div>

            <div className="walk-tools">
              <button type="button" className="btn btn-icon btn-sm fs-fade" aria-label="Zoom in" onClick={() => w()?.zoom(1)}>
                +
              </button>
              <button type="button" className="btn btn-icon btn-sm fs-fade" aria-label="Zoom out" onClick={() => w()?.zoom(-1)}>
                −
              </button>
              <button
                type="button"
                className="btn btn-icon btn-sm walk-fs-btn"
                aria-label={fs.full ? 'Exit full screen' : 'Full screen'}
                aria-pressed={fs.full}
                onClick={toggleFull}
              >
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
                  <path
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    d={fs.full ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'}
                  />
                </svg>
              </button>
            </div>

            <div className="walk-nav fs-fade" role="group" aria-label="Shutter and views">
              <button type="button" className="btn btn-primary btn-xs walk-shutter" aria-pressed={shutterOpen} onClick={() => w()?.toggleShutter()}>
                {shutterOpen ? 'Close shutter' : 'Open shutter'}
              </button>
              {walkthrough.hotspots.map((h) => (
                <button key={h.id} type="button" className="btn btn-chip btn-xs" aria-pressed={spot === h.id} onClick={() => w()?.goTo(h.id)}>
                  {h.label}
                </button>
              ))}
            </div>

            <div className="dpad fs-fade" role="group" aria-label="Walk controls">
              {DPAD.map((d) => (
                <button key={d.key} type="button" className={`btn btn-icon dpad-${d.cls}`} aria-label={d.label} {...hold(d.key)}>
                  <span aria-hidden="true">{d.icon}</span>
                </button>
              ))}
            </div>

            {fs.full && (
              <>
                <div className="walk-finish fs-fade" role="group" aria-label="Metal finish">
                  {FINISH_ORDER.map((k) => (
                    <button
                      key={k}
                      type="button"
                      className="btn btn-chip btn-xs"
                      aria-pressed={fin.finish === k}
                      onClick={() => viewerStore.set({ finish: k })}
                    >
                      {FINISHES[k].short}
                    </button>
                  ))}
                  {fin.finish === 'powder' && (
                    <div className="dot-row" role="group" aria-label="Powder coat colour">
                      {Object.entries(POWDER_COLORS).map(([name, hex]) => (
                        <button
                          key={name}
                          type="button"
                          className="color-dot"
                          style={{ '--dot': hex }}
                          aria-pressed={fin.powder === name}
                          aria-label={`${name} powder coat`}
                          title={name}
                          onClick={() => viewerStore.set({ powder: name })}
                        />
                      ))}
                    </div>
                  )}
                </div>
                <p className="walk-hint label-mono fs-fade" aria-hidden="true">
                  {desktop ? 'Drag to look · W A S D to walk · Esc to exit' : 'Drag to look'}
                </p>
              </>
            )}
          </div>

          <p className="walk-note">{walkthrough.note}</p>
        </div>
        </div>
      </div>
    </section>
  );
}
