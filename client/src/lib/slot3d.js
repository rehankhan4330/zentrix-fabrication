import { useCallback, useEffect, useState } from 'react';

/**
 * Decides when a heavy 3D viewer may run (no three.js import here).
 *
 * - Only ONE viewer (one WebGL context) is active at a time; starting one disposes the other.
 * - On every device (desktop and mobile) a viewer starts automatically when it comes within `near`
 *   px of the viewport - no tap needed - but never takes over from an active viewer that is still
 *   meaningfully on screen. It is fully disposed when it is more than `far` px away.
 * - A viewer started by a visitor action (e.g. "View in 3D" elsewhere) keeps the slot until it is far away.
 */
export const isDesktop3D = () =>
  typeof window !== 'undefined' && window.matchMedia('(min-width: 900px) and (hover: hover)').matches;

// px of a viewer that must be on screen for it to count as "visible" (keeps the slot / wins it)
const VISIBLE_PX = 120;
const THRESHOLDS = Array.from({ length: 21 }, (_, i) => i / 20);

const slots = new Map(); // id -> { near, visible, setRun }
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

/** Pick a near viewer when the active one is off screen (and not pinned / held). */
function resolve() {
  const cur = active && slots.get(active);
  if (cur && (cur.visible || held === active)) return;
  if (cur && pinned && cur.near) return;
  let pick = null;
  for (const [id, s] of slots) {
    if (!s.near) continue;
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

export function use3DSlot(id, ref, { near = 800, far = 1600 } = {}) {
  const [desktop] = useState(isDesktop3D);
  const [run, setRun] = useState(false);

  useEffect(() => {
    const s = { near: false, visible: false, setRun };
    slots.set(id, s);
    const el = ref.current;
    const observers = [];
    if (el && 'IntersectionObserver' in window) {
      const watch = (margin, cb, threshold = 0) => {
        const io = new IntersectionObserver(([e]) => cb(e), { rootMargin: `${margin}px 0px`, threshold });
        io.observe(el);
        observers.push(io);
      };
      watch(near, (e) => {
        s.near = e.isIntersecting;
        resolve();
      });
      watch(
        0,
        (e) => {
          const h = e.isIntersecting ? e.intersectionRect.height : 0;
          s.visible = h >= Math.min(VISIBLE_PX, e.boundingClientRect.height * 0.5);
          resolve();
        },
        THRESHOLDS,
      );
      watch(far, (e) => {
        if (!e.isIntersecting) {
          stopSlot(id);
          resolve();
        }
      });
    } else {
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
        resolve();
      }
    };
  }, [id, near, far, ref]);

  const start = useCallback(() => startSlot(id, true), [id]);
  return { run, desktop, start };
}
