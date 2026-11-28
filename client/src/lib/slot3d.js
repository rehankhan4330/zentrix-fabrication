import { useCallback, useEffect, useState } from 'react';

/**
 * Decides when a heavy 3D viewer may run (no three.js import here).
 *
 * - Only ONE viewer is active at a time; starting one disposes the other.
 * - Desktop (>= 900px and hover): a viewer auto-starts when it comes within `near` px of the
 *   viewport, but never takes over from an active viewer that is still on screen. It is fully
 *   disposed when it is more than `far` px away.
 * - Mobile / touch: nothing starts automatically; the visitor taps "Tap to view in 3D".
 * - A viewer started by the visitor (tap / "View in 3D") keeps the slot until it is far away.
 */
export const isDesktop3D = () =>
  typeof window !== 'undefined' && window.matchMedia('(min-width: 900px) and (hover: hover)').matches;

const slots = new Map(); // id -> { near, visible, auto, setRun }
let active = null;
let pinned = false;
let held = null; // viewer that must stay active (full screen), whatever is on screen behind it

function startSlot(id, manual) {
  const s = slots.get(id);
  if (!s) return;
  if (active !== id) {
    const prev = active && slots.get(active);
    if (prev) prev.setRun(false);
    active = id;
    s.setRun(true);
  }
  pinned = Boolean(manual);
}

function stopSlot(id) {
  if (active !== id || held === id) return;
  active = null;
  pinned = false;
  slots.get(id)?.setRun(false);
}

/** Desktop auto mode: pick a near viewer when the active one is off screen (and not pinned). */
function resolve() {
  const cur = active && slots.get(active);
  if (cur && (cur.visible || pinned || held === active)) return;
  let pick = null;
  for (const [id, s] of slots) {
    if (!s.auto || !s.near) continue;
    if (s.visible) {
      pick = id;
      break;
    }
    if (!pick) pick = id;
  }
  if (pick && pick !== active) startSlot(pick, false);
}

/** Ask a viewer to start (e.g. "View in 3D" elsewhere on the page) - counts as a visitor action. */
export function request3D(id) {
  startSlot(id, true);
}

/**
 * Keep a viewer active while it is full screen: in full screen its section is out of the page flow,
 * so the observers would otherwise hand the slot to another viewer.
 */
export function hold3D(id, on) {
  if (on) {
    held = id;
    if (active !== id) startSlot(id, true);
  } else if (held === id) {
    held = null;
    resolve();
  }
}

export function use3DSlot(id, ref, { near = 200, far = 1200 } = {}) {
  const [desktop] = useState(isDesktop3D);
  const [run, setRun] = useState(false);

  useEffect(() => {
    const s = { near: false, visible: false, auto: desktop, setRun };
    slots.set(id, s);
    const el = ref.current;
    const observers = [];
    if (el && 'IntersectionObserver' in window) {
      const watch = (margin, cb) => {
        const io = new IntersectionObserver(([e]) => cb(e.isIntersecting), { rootMargin: `${margin}px 0px` });
        io.observe(el);
        observers.push(io);
      };
      watch(near, (v) => {
        s.near = v;
        resolve();
      });
      watch(0, (v) => {
        s.visible = v;
        resolve();
      });
      watch(far, (v) => {
        if (!v) {
          stopSlot(id);
          resolve();
        }
      });
    } else if (desktop) {
      s.near = true;
      s.visible = true;
      resolve();
    }
    return () => {
      observers.forEach((o) => o.disconnect());
      slots.delete(id);
      if (active === id) {
        active = null;
        pinned = false;
      }
    };
  }, [id, desktop, near, far, ref]);

  const start = useCallback(() => startSlot(id, true), [id]);
  return { run, desktop, start };
}
