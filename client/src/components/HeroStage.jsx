import { useEffect, useRef, useState } from 'react';
import { grillDesigns, viewerModels, viewerSpecs } from '../content/site.js';
import { FINISHES, FINISH_ORDER, POWDER_COLORS } from '../three/finishes.js';
import { use3DSlot } from '../lib/slot3d.js';
import { useViewerState, viewerStore } from '../lib/viewerStore.js';
import { trackOnce } from '../lib/track.js';
import StagePlaceholder from './StagePlaceholder.jsx';

function whenIdle(fn) {
  if ('requestIdleCallback' in window) {
    const id = window.requestIdleCallback(fn, { timeout: 1500 });
    return () => window.cancelIdleCallback(id);
  }
  const t = setTimeout(fn, 300);
  return () => clearTimeout(t);
}

/**
 * Interactive 3D model viewer (hero). three.js is loaded lazily when the stage is near the
 * viewport, on desktop and mobile alike (no tap needed). One 3D viewer at a time (slot3d).
 */
export default function HeroStage() {
  const wrapRef = useRef(null);
  const hostRef = useRef(null);
  const viewerRef = useRef(null);
  const { run } = use3DSlot('hero', wrapRef);
  const [status, setStatus] = useState('idle'); // idle | loading | ready | fail
  const st = useViewerState();

  useEffect(() => {
    if (!run) {
      setStatus((s) => (s === 'fail' ? s : 'idle'));
      return undefined;
    }
    let disposed = false;
    const go = async () => {
      setStatus('loading');
      try {
        const { HeroViewer } = await import('../three/HeroViewer.js');
        if (disposed) return;
        const v = new HeroViewer(hostRef.current, {
          onInteract: () => trackOnce('ViewContent', { content_name: '3D viewer' }),
        });
        v.apply(viewerStore.get());
        viewerRef.current = v;
        setStatus('ready');
      } catch (err) {
        console.warn('[3D] viewer could not start:', err?.message);
        if (!disposed) setStatus('fail');
      }
    };
    // auto-start (every device) waits for an idle moment so it never blocks the first paint
    const cancelIdle = whenIdle(go);
    return () => {
      disposed = true;
      cancelIdle();
      viewerRef.current?.dispose();
      viewerRef.current = null;
    };
  }, [run]);

  useEffect(() => {
    viewerRef.current?.apply(st);
  }, [st, status]);

  const spec = viewerSpecs[st.model];
  const finish = FINISHES[st.finish];
  const set = (p) => {
    viewerStore.set(p);
    trackOnce('ViewContent', { content_name: '3D viewer' });
  };

  return (
    <div className="viewer clay-card" id="viewer" ref={wrapRef}>
      <div className="viewer-tabs" role="group" aria-label="Choose a model">
        {viewerModels.map((m) => (
          <button
            key={m.id}
            type="button"
            className="btn btn-chip"
            aria-pressed={st.model === m.id}
            onClick={() => set({ model: m.id })}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* stage + its Blueprint toggle: overlaid on desktop, below the canvas on phones */}
      <div className="stage-wrap">
        <div className={`stage stage-hero ${st.blueprint ? 'is-blueprint' : ''}`}>
          <div
            className="stage-canvas"
            ref={hostRef}
            role="img"
            aria-label={`3D model of a ${spec.title.toLowerCase()} in ${finish.label.toLowerCase()}. Drag to rotate.`}
          />
          {status !== 'ready' && <StagePlaceholder status={status} label={spec.title} />}
          <span className="stage-hint label-mono" aria-hidden="true">
            Drag to rotate
          </span>
        </div>
        <button
          type="button"
          className="btn btn-sm stage-blueprint"
          aria-pressed={st.blueprint}
          onClick={() => set({ blueprint: !st.blueprint })}
        >
          Blueprint
        </button>
      </div>

      {st.model === 'grill' && (
        <div className="viewer-row" role="group" aria-label="Grill design">
          <span className="label-mono">Design</span>
          <div className="chip-row">
            {grillDesigns.map((g) => (
              <button
                key={g.id}
                type="button"
                className="btn btn-chip btn-xs"
                aria-pressed={st.grill === g.id}
                onClick={() => set({ grill: g.id })}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="viewer-bottom">
        <dl className="spec-panel" aria-live="polite">
          <div className="spec-title">{spec.title}</div>
          {spec.rows.map(([k, v]) => (
            <div className="spec-row" key={k}>
              <dt className="label-mono">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
          <div className="spec-row">
            <dt className="label-mono">Finish</dt>
            <dd>
              {finish.label}
              {st.finish === 'powder' ? ` (${st.powder})` : ''}
            </dd>
          </div>
        </dl>

        <div className="finish-switch" role="group" aria-label="Metal finish">
          <span className="label-mono">Metal finish</span>
          <div className="chip-row">
            {FINISH_ORDER.map((k) => (
              <button
                key={k}
                type="button"
                className="btn btn-chip btn-xs"
                aria-pressed={st.finish === k}
                onClick={() => set({ finish: k })}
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
                  onClick={() => set({ powder: name })}
                />
              ))}
            </div>
          )}
        </div>
      </div>
      <p className="sr-only">
        Text alternative: the 3D viewer shows a sample {spec.title.toLowerCase()} that you can rotate. All of our work is
        made to your measurements.
      </p>
    </div>
  );
}
