import { useCallback, useEffect, useRef, useState } from 'react';

const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;

/**
 * Fullscreen for a whole block (canvas + its controls), not just the canvas.
 * Uses the Fullscreen API (with webkit prefix). Where it is missing or fails (iPhone Safari),
 * falls back to a "pseudo fullscreen": the block is fixed over the page (CSS class), page scroll is
 * locked, Esc closes it. Focus returns to the element that opened it.
 *
 * @returns {{ full: boolean, mode: null|'native'|'pseudo', enter: Function, exit: Function, toggle: Function }}
 */
export function useFullscreen(ref, { onChange } = {}) {
  const [mode, setMode] = useState(null);
  const returnFocus = useRef(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // Native fullscreen changes (also when the browser exits on Esc).
  useEffect(() => {
    const sync = () => {
      const isFull = Boolean(ref.current) && fsElement() === ref.current;
      setMode((m) => (isFull ? 'native' : m === 'native' ? null : m));
    };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, [ref]);

  // Pseudo fullscreen: lock page scroll, Esc closes, hide the floating page buttons (CSS).
  useEffect(() => {
    if (mode !== 'pseudo') return undefined;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = 'hidden';
    document.body.classList.add('zx-pseudo-full');
    const onKey = (e) => {
      if (e.key === 'Escape') setMode(null);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      html.style.overflow = prev;
      document.body.classList.remove('zx-pseudo-full');
      document.removeEventListener('keydown', onKey);
    };
  }, [mode]);

  // Tell the owner (3D viewer) and restore focus after exit.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    onChangeRef.current?.(Boolean(mode), mode);
    if (!mode && returnFocus.current) {
      returnFocus.current.focus?.({ preventScroll: true });
      returnFocus.current = null;
    }
  }, [mode]);

  const enter = useCallback(async () => {
    const el = ref.current;
    if (!el) return;
    returnFocus.current = document.activeElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!req) {
      setMode('pseudo');
      return;
    }
    try {
      await req.call(el);
    } catch {
      setMode('pseudo');
      return;
    }
    // Some browsers resolve without entering fullscreen (or return nothing): fall back.
    setTimeout(() => {
      if (fsElement() !== el) setMode((m) => m || 'pseudo');
    }, 400);
  }, [ref]);

  const exit = useCallback(() => {
    if (fsElement()) {
      const ex = document.exitFullscreen || document.webkitExitFullscreen;
      try {
        const p = ex?.call(document);
        p?.catch?.(() => {});
      } catch {
        /* already left */
      }
    }
    setMode(null);
  }, []);

  const toggle = useCallback(() => (mode ? exit() : enter()), [mode, enter, exit]);

  return { full: Boolean(mode), mode, enter, exit, toggle };
}

/**
 * While `active`, returns true after `ms` without pointer / key / touch input inside `ref`
 * (controls fade out). Never while a pointer is held down (walking with the D-pad) or a
 * control has keyboard focus.
 */
export function useIdle(ref, active, ms = 3500) {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!active || !el) {
      setIdle(false);
      return undefined;
    }
    let t = 0;
    let pressing = false;
    const schedule = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        const focusedControl = el.contains(document.activeElement) && document.activeElement?.matches?.(':focus-visible') && document.activeElement.tagName === 'BUTTON';
        if (pressing || focusedControl) schedule();
        else setIdle(true);
      }, ms);
    };
    const wake = () => {
      setIdle(false);
      schedule();
    };
    const down = () => {
      pressing = true;
      wake();
    };
    const up = () => {
      pressing = false;
      wake();
    };
    el.addEventListener('pointermove', wake, { passive: true });
    el.addEventListener('pointerdown', down, { passive: true });
    window.addEventListener('pointerup', up, { passive: true });
    window.addEventListener('pointercancel', up, { passive: true });
    el.addEventListener('wheel', wake, { passive: true });
    document.addEventListener('keydown', wake);
    wake();
    return () => {
      clearTimeout(t);
      el.removeEventListener('pointermove', wake);
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wake);
      document.removeEventListener('keydown', wake);
    };
  }, [ref, active, ms]);
  return idle;
}
