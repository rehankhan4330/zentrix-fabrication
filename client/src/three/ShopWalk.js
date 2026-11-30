/**
 * First-person shop walkthrough: four shops, shutter open/close with door gating,
 * WASD / arrow keys + on-screen D-pad (left / right = side-step), drag to look, zoom (wheel only in fullscreen),
 * hotspot glide tweens, AABB collisions, animated shopkeeper, PCFSoft 2048 shadows,
 * hemisphere light, baked contact shadows, ACES tone mapping.
 *
 * INTERIM implementation (reference/index.html was not available). Public API used by React:
 *   new ShopWalk(host, { onState, onInteract })
 *   .setShop(id) .toggleShutter() .goTo(spot) .setMove(key, on) .setAnalog(f, s) .nudge(key) .zoom(dir)
 *   .setFullscreen(bool) .dispose()
 */
import * as THREE from 'three';
import { acquireShared, releaseShared, applyFinish, disposeTree, onFinishChange } from './materials.js';
import { viewerStore } from '../lib/viewerStore.js';
import { webglAvailable } from './HeroViewer.js';
import { buildGrocery } from './shops/grocery.js';
import { buildMedical } from './shops/medical.js';
import { buildGarments } from './shops/garments.js';
import { buildMobile } from './shops/mobile.js';

const SHOPS = { grocery: buildGrocery, medical: buildMedical, garments: buildGarments, mobile: buildMobile };
const EYE = 1.6;
const RADIUS = 0.24;
const SPEED = 1.9;
const BOUNDS = { minX: -4.5, maxX: 4.5, minZ: -7, maxZ: 6 };
const FOV = { base: 64, min: 34, max: 76 };

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class ShopWalk {
  constructor(host, { onState, onInteract } = {}) {
    if (!webglAvailable()) throw new Error('WebGL not available');
    this.host = host;
    this.onState = onState || (() => {});
    this.onInteract = onInteract || (() => {});
    this.reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.shared = acquireShared();
    this.shopReq = 'grocery';
    this.syncFinish();
    this.unFinish = viewerStore.subscribe(() => {
      this.syncFinish();
      this.kick();
    });
    this.unFinish2 = onFinishChange(() => this.kick());

    // Phones / touch devices: no antialias, pixel ratio 1.25, no shadows. Desktop: pixel ratio max 1.5.
    const small = host.clientWidth < 600 || window.innerWidth < 768 || window.matchMedia('(pointer: coarse)').matches;
    const r = new THREE.WebGLRenderer({ antialias: !small, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.25 : 1.5));
    r.outputEncoding = THREE.sRGBEncoding;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.74;
    r.shadowMap.enabled = !small;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.domElement.setAttribute('aria-hidden', 'true');
    host.appendChild(r.domElement);
    this.renderer = r;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xe9edf1);
    scene.fog = new THREE.Fog(0xe9edf1, 14, 30);
    this.scene = scene;

    // soft neutral studio backdrop
    const back = new THREE.Mesh(new THREE.SphereGeometry(28, 32, 16), this.shared.M.backdrop);
    back.position.set(0, 0, -2);
    scene.add(back);

    const hemi = new THREE.HemisphereLight(0xffffff, 0xd8d2c8, 0.85);
    const key = new THREE.DirectionalLight(0xfff4e8, 2.1);
    key.position.set(-5, 9, 6); // top-left
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.target.position.set(0, 0, -3);
    const inside1 = new THREE.PointLight(0xfff1df, 0.9, 7, 2);
    inside1.position.set(0, 2.8, -2.2);
    const inside2 = new THREE.PointLight(0xfff1df, 0.9, 7, 2);
    inside2.position.set(0, 2.8, -5.2);
    scene.add(hemi, key, key.target, inside1, inside2);

    this.camera = new THREE.PerspectiveCamera(FOV.base, 1, 0.05, 60);
    this.camera.rotation.order = 'YXZ';
    this.fovTarget = FOV.base;

    this.pos = new THREE.Vector2(0, 3.4);
    this.yaw = 0;
    this.pitch = -0.04;
    this.keys = new Set();
    this.moves = new Set();
    this.analog = { f: 0, s: 0 }; // on-screen joystick: forward / strafe, each -1..1
    this.shutterOpen = 0;
    this.shutterTarget = 0;
    this.glide = null;
    this.fullscreen = false;
    this.visible = true;
    this.raf = 0;
    this.time = 0;
    this.lastActive = 0;

    this.bindInput();
    this.setShop('grocery');

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.io = new IntersectionObserver((e) => {
      this.visible = e.some((x) => x.isIntersecting);
      if (this.visible) this.kick();
    });
    this.io.observe(host);
    this.onVis = () => !document.hidden && this.kick();
    document.addEventListener('visibilitychange', this.onVis);
    this.resize();
    this.kick();
  }

  /** Shop scenes use the shop finish; the Steel scene its stainless-only finish. */
  syncFinish() {
    const s = viewerStore.get();
    const key = this.shopReq === 'steel' ? s.steelFinish : s.finish;
    if (key !== this.shared.finish.key || s.powder !== this.shared.finish.powder) applyFinish(key, s.powder);
  }

  /* ---------- shops ---------- */
  setShop(id) {
    this.shopReq = id;
    this.syncFinish();
    if (id === 'steel') {
      // "Steel works" scene and its builders load on demand (own chunk); the old scene stays until it is ready
      import('./shops/steel.js')
        .then(({ buildSteel }) => {
          if (this.disposed || this.shopReq !== id) return;
          this.useShop(buildSteel());
        })
        .catch((err) => console.warn('[3D] steel scene could not load:', err?.message));
      return;
    }
    this.useShop((SHOPS[id] || buildGrocery)());
  }

  useShop(shop) {
    if (this.shop) {
      this.scene.remove(this.shop.group);
      disposeTree(this.shop.group);
    }
    this.shop = shop;
    this.scene.add(this.shop.group);
    this.shutterOpen = 0;
    this.shutterTarget = 0;
    this.updateShutter();
    const o = this.shop.hotspots.outside;
    this.pos.set(o.x, o.z);
    this.yaw = o.yaw;
    this.pitch = o.pitch;
    this.glide = null;
    this.onState({ shutterOpen: false, spot: 'outside' });
    this.kick();
  }

  toggleShutter() {
    this.setShutter(this.shutterTarget < 0.5);
    this.onInteract();
  }

  setShutter(open) {
    this.shutterTarget = open ? 1 : 0;
    if (this.reduce) this.shutterOpen = this.shutterTarget;
    this.onState({ shutterOpen: open });
    this.kick();
  }

  updateShutter() {
    const s = this.shop.shutter;
    const k = Math.max(0.03, 1 - this.shutterOpen);
    s.scale.y = k;
    const map = this.shared.M.shutter.map;
    if (map) map.repeat.y = 6 * k;
  }

  /* ---------- navigation ---------- */
  goTo(spot) {
    const h = this.shop.hotspots[spot];
    if (!h) return;
    this.onInteract();
    const inside = h.z < 0;
    let delay = 0;
    if (inside && this.shutterTarget < 1) {
      this.setShutter(true);
      delay = this.reduce ? 0 : 0.7;
    }
    const dist = Math.hypot(h.x - this.pos.x, h.z - this.pos.y);
    this.glide = {
      spot,
      t: -delay,
      dur: this.reduce ? 0.001 : THREE.MathUtils.clamp(dist / 2.4, 0.8, 2.2),
      from: { x: this.pos.x, z: this.pos.y, yaw: this.yaw, pitch: this.pitch },
      to: { ...h, yaw: this.yaw + wrapAngle(h.yaw - this.yaw) },
    };
    this.kick();
  }

  setMove(key, on) {
    if (on) {
      this.moves.add(key);
      this.glide = null;
      this.onInteract();
      this.host.focus?.({ preventScroll: true });
    } else this.moves.delete(key);
    this.kick();
  }

  /** Analog walk from the on-screen joystick: f = forward (+) / back (-), s = right (+) / left (-), length <= 1. */
  setAnalog(f, s) {
    const was = this.analog.f || this.analog.s;
    this.analog = { f, s };
    if ((f || s) && !was) {
      this.glide = null;
      this.onInteract();
    }
    this.kick();
  }

  /** Single step (keyboard activation of a walk control). */
  nudge(key) {
    this.moves.add(key);
    this.kick();
    setTimeout(() => this.moves.delete(key), 220);
  }

  zoom(dir) {
    this.fovTarget = THREE.MathUtils.clamp(this.fovTarget - dir * 8, FOV.min, FOV.max);
    this.onInteract();
    this.kick();
  }

  /**
   * Fullscreen (native or pseudo). `container` is the fullscreen block: while fullscreen, walking keys
   * work wherever focus is inside it (e.g. after pressing a shop tab or the shutter button).
   */
  setFullscreen(on, container) {
    this.fullscreen = on;
    if (this.keyTarget) {
      this.keyTarget.removeEventListener('keydown', this.onKeyDown);
      this.keyTarget.removeEventListener('keyup', this.onKeyUp);
      this.keyTarget = null;
    }
    if (on && container && container !== this.host) {
      container.addEventListener('keydown', this.onKeyDown);
      container.addEventListener('keyup', this.onKeyUp);
      this.keyTarget = container;
    }
    if (!on) this.keys.clear();
    setTimeout(() => this.resize(), 50);
  }

  /* ---------- collisions ---------- */
  blocked(x, z) {
    if (x < BOUNDS.minX || x > BOUNDS.maxX || z < BOUNDS.minZ || z > BOUNDS.maxZ) return true;
    const list = this.shutterOpen < 0.85 ? [...this.shop.colliders, this.shop.gate] : this.shop.colliders;
    for (const b of list) {
      const cx = THREE.MathUtils.clamp(x, b.minX, b.maxX);
      const cz = THREE.MathUtils.clamp(z, b.minZ, b.maxZ);
      if ((x - cx) ** 2 + (z - cz) ** 2 < RADIUS * RADIUS) return true;
    }
    return false;
  }

  tryMove(dx, dz) {
    if (!this.blocked(this.pos.x + dx, this.pos.y)) this.pos.x += dx;
    if (!this.blocked(this.pos.x, this.pos.y + dz)) this.pos.y += dz;
  }

  /* ---------- input ---------- */
  bindInput() {
    const host = this.host;
    const el = this.renderer.domElement;
    const KEYMAP = {
      KeyW: 'forward',
      ArrowUp: 'forward',
      KeyS: 'back',
      ArrowDown: 'back',
      KeyA: 'strafeL',
      KeyD: 'strafeR',
      ArrowLeft: 'strafeL', // arrows side-step like A / D; looking around is drag only
      ArrowRight: 'strafeR',
    };
    this.onKeyDown = (e) => {
      const k = KEYMAP[e.code];
      if (!k) return;
      e.preventDefault();
      if (!this.keys.has(k)) this.onInteract();
      this.keys.add(k);
      this.glide = null;
      this.kick();
    };
    this.onKeyUp = (e) => {
      const k = KEYMAP[e.code];
      if (k) this.keys.delete(k);
    };
    this.onBlur = () => this.keys.clear();
    host.addEventListener('keydown', this.onKeyDown);
    host.addEventListener('keyup', this.onKeyUp);
    host.addEventListener('blur', this.onBlur);

    let down = false;
    let lx = 0;
    let ly = 0;
    this.onDown = (e) => {
      down = true;
      lx = e.clientX;
      ly = e.clientY;
      host.focus?.({ preventScroll: true });
      this.onInteract();
    };
    this.onMove = (e) => {
      if (!down) return;
      const dx = e.clientX - lx;
      const dy = e.clientY - ly;
      lx = e.clientX;
      ly = e.clientY;
      this.glide = null;
      this.yaw += dx * 0.005;
      if (e.pointerType === 'mouse' || this.fullscreen) this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.004, -0.7, 0.6);
      this.kick();
    };
    this.onUp = () => (down = false);
    el.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);

    this.onWheel = (e) => {
      if (!this.fullscreen) return; // wheel zoom only in fullscreen; page scrolls otherwise
      e.preventDefault();
      this.zoom(e.deltaY < 0 ? 0.5 : -0.5);
    };
    host.addEventListener('wheel', this.onWheel, { passive: false });
  }

  /* ---------- loop ---------- */
  resize() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.kick();
  }

  kick() {
    this.lastActive = this.time;
    if (this.raf || !this.visible || document.hidden || this.disposed) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  tick = (now) => {
    this.raf = 0;
    if (this.disposed) return;
    const dt = Math.min(0.05, (now - this.last) / 1000); // dt cap
    this.last = now;
    this.time += dt;

    // shutter
    if (this.shutterOpen !== this.shutterTarget) {
      const d = this.shutterTarget - this.shutterOpen;
      this.shutterOpen += Math.sign(d) * Math.min(Math.abs(d), dt * 0.9);
      this.updateShutter();
      this.lastActive = this.time;
    }

    // glide tween
    if (this.glide) {
      const g = this.glide;
      g.t += dt;
      const t = THREE.MathUtils.clamp(g.t / g.dur, 0, 1);
      if (g.t > 0) {
        const e = easeInOut(t);
        this.pos.set(g.from.x + (g.to.x - g.from.x) * e, g.from.z + (g.to.z - g.from.z) * e);
        this.yaw = g.from.yaw + (g.to.yaw - g.from.yaw) * e;
        this.pitch = g.from.pitch + (g.to.pitch - g.from.pitch) * e;
      }
      if (t >= 1) {
        this.onState({ spot: g.spot });
        this.glide = null;
      }
      this.lastActive = this.time;
    }

    // walking
    const act = new Set([...this.keys, ...this.moves]);
    const analog = this.analog.f || this.analog.s;
    if (act.size || analog) {
      let f = 0;
      let s = 0;
      if (act.has('forward')) f += 1;
      if (act.has('back')) f -= 1;
      if (act.has('strafeL')) s -= 1;
      if (act.has('strafeR')) s += 1;
      const kl = Math.hypot(f, s);
      if (kl) {
        f /= kl;
        s /= kl;
      }
      f += this.analog.f;
      s += this.analog.s;
      const len = Math.hypot(f, s);
      if (len > 0.001) {
        const sin = Math.sin(this.yaw);
        const cos = Math.cos(this.yaw);
        const v = (SPEED * dt * Math.min(1, len)) / len; // analog speed, never faster than full speed
        this.tryMove((-sin * f + cos * s) * v, (-cos * f - sin * s) * v);
        this.onState({ spot: '' });
      }
      this.lastActive = this.time;
    }

    // zoom
    if (Math.abs(this.camera.fov - this.fovTarget) > 0.05) {
      this.camera.fov += (this.fovTarget - this.camera.fov) * (1 - Math.exp(-dt * 10));
      this.camera.updateProjectionMatrix();
      this.lastActive = this.time;
    }

    const bob = act.has('forward') || act.has('back') || Math.abs(this.analog.f) > 0.2 ?Math.sin(this.time * 9) * 0.012 : 0;
    this.camera.position.set(this.pos.x, EYE + (this.reduce ? 0 : bob), this.pos.y);
    this.camera.rotation.set(this.pitch, this.yaw, 0);

    for (const a of this.shop.animated) a.userData.update?.(this.reduce ? 0 : dt, this.camera);

    this.renderer.render(this.scene, this.camera);
    // keep animating (fans, shopkeeper) while visible; idle loops slow down to save battery
    if (this.visible && !document.hidden) {
      if (this.reduce && this.time - this.lastActive > 0.2) return;
      this.raf = requestAnimationFrame(this.tick);
    }
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.io.disconnect();
    this.unFinish();
    this.unFinish2();
    document.removeEventListener('visibilitychange', this.onVis);
    this.host.removeEventListener('keydown', this.onKeyDown);
    this.host.removeEventListener('keyup', this.onKeyUp);
    this.host.removeEventListener('blur', this.onBlur);
    this.host.removeEventListener('wheel', this.onWheel);
    this.keyTarget?.removeEventListener('keydown', this.onKeyDown);
    this.keyTarget?.removeEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
    disposeTree(this.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
    this.renderer.domElement.remove();
    releaseShared();
  }
}
