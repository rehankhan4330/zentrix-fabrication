import { useSyncExternalStore } from 'react';
import { request3D } from './slot3d.js';

/**
 * Tiny shared store for the 3D viewers, so Services ("View in 3D") can drive the hero
 * viewer, and the finish switcher affects every viewer.
 */
let state = {
  model: 'rack',
  grill: 'straight',
  steel: 'railing', // steel object shown when model = 'steel'
  blueprint: false,
  finish: 'stainless', // shop items (racks, counters, glass work, grills)
  steelFinish: 'ssMirror', // steel works items: stainless finishes only (STEEL_FINISH_ORDER)
  powder: 'Black',
};
const listeners = new Set();

export const viewerStore = {
  get: () => state,
  set(partial) {
    state = { ...state, ...partial };
    listeners.forEach((l) => l(state));
  },
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

export function useViewerState() {
  return useSyncExternalStore(viewerStore.subscribe, viewerStore.get, viewerStore.get);
}

export function scrollToId(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}

/** Switch the hero viewer to a model (and steel object), start it (also on mobile) and bring it into view. */
export function showModel(model, extra) {
  viewerStore.set({ model, blueprint: false, ...extra });
  request3D('hero');
  scrollToId('viewer');
}
