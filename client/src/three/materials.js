/**
 * Shared materials, canvas textures, environment map and the rounded-box helper (RB).
 *
 * INTERIM implementation written from the brief while reference/index.html was missing.
 * When the reference arrives, port its M / finish system / textures here exactly.
 *
 * Both viewers share one set of materials (ref-counted) so the finish switcher
 * affects the hero viewer and the shop walkthrough at the same time.
 */
import * as THREE from 'three';
import { POWDER_COLORS, finishOf } from './finishes.js';

let shared = null;
let refs = 0;
const listeners = new Set();

/* ---------------- canvas textures ---------------- */
export function canvasTexture(w, h, draw, { repeat, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.encoding = THREE.sRGBEncoding;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

/** Equirectangular studio environment as a CanvasTexture (no PMREM, by design). */
function makeEnv() {
  const t = canvasTexture(512, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.45, '#e9edf1');
    grad.addColorStop(0.52, '#b9c2cb');
    grad.addColorStop(1, '#5d6875');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    // soft boxes for metallic highlights
    g.fillStyle = 'rgba(255,255,255,0.95)';
    g.fillRect(w * 0.08, h * 0.12, w * 0.16, h * 0.18);
    g.fillRect(w * 0.58, h * 0.08, w * 0.22, h * 0.12);
    g.fillStyle = 'rgba(255,200,160,0.55)';
    g.fillRect(w * 0.36, h * 0.2, w * 0.08, h * 0.1);
  });
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

function brushed() {
  return canvasTexture(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#808080';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 1400; i++) {
        const y = Math.random() * h;
        const v = 110 + Math.random() * 40;
        g.strokeStyle = `rgba(${v},${v},${v},0.35)`;
        g.lineWidth = Math.random() * 1.2;
        g.beginPath();
        const x = Math.random() * w;
        g.moveTo(x, y);
        g.lineTo(x + 40 + Math.random() * 160, y);
        g.stroke();
      }
    },
    { repeat: [2, 2], srgb: false }
  );
}

function spangle() {
  return canvasTexture(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#9aa3ab';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) {
        const v = 140 + Math.random() * 90;
        g.fillStyle = `rgba(${v},${v + 4},${v + 8},0.55)`;
        g.beginPath();
        const x = Math.random() * w;
        const y = Math.random() * h;
        const r = 6 + Math.random() * 22;
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + Math.random() * 0.4;
          const rr = r * (0.6 + Math.random() * 0.5);
          g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        g.fill();
      }
    },
    { repeat: [2, 2] }
  );
}

function perforation() {
  return canvasTexture(
    128,
    128,
    (g, w, h) => {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#2a3038';
      for (let y = 8; y < h; y += 16) {
        for (let x = 8; x < w; x += 16) {
          g.beginPath();
          g.arc(x, y, 3.2, 0, Math.PI * 2);
          g.fill();
        }
      }
    },
    { repeat: [8, 12] }
  );
}

function tiles() {
  return canvasTexture(
    512,
    512,
    (g, w, h) => {
      g.fillStyle = '#e6e2da';
      g.fillRect(0, 0, w, h);
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          const v = 226 + Math.random() * 10;
          g.fillStyle = `rgb(${v},${v - 3},${v - 9})`;
          g.fillRect(x * 128 + 2, y * 128 + 2, 124, 124);
        }
      }
      g.strokeStyle = '#c9c3b8';
      g.lineWidth = 3;
      for (let i = 0; i <= 4; i++) {
        g.beginPath();
        g.moveTo(i * 128, 0);
        g.lineTo(i * 128, h);
        g.moveTo(0, i * 128);
        g.lineTo(w, i * 128);
        g.stroke();
      }
    },
    { repeat: [3, 4] }
  );
}

function slats() {
  return canvasTexture(
    64,
    256,
    (g, w, h) => {
      for (let y = 0; y < h; y += 16) {
        const grad = g.createLinearGradient(0, y, 0, y + 16);
        grad.addColorStop(0, '#d7dce1');
        grad.addColorStop(0.5, '#aeb6be');
        grad.addColorStop(0.9, '#8b949d');
        grad.addColorStop(1, '#6f7881');
        g.fillStyle = grad;
        g.fillRect(0, y, w, 16);
      }
    },
    { repeat: [1, 6] }
  );
}

/** Generic sign texture (shop boards, posters). */
export function signTexture(text, { bg = '#1b2430', fg = '#ffffff', accent = '#ff6a1f', w = 1024, h = 192, sub = '' } = {}) {
  return canvasTexture(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = accent;
    g.fillRect(0, h - 14, w, 14);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const fit = (weight, size, family, str) => {
      let s = size;
      g.font = `${weight} ${Math.round(s)}px ${family}`;
      const tw = g.measureText(str).width;
      if (tw > w * 0.88) {
        s = (s * w * 0.88) / tw;
        g.font = `${weight} ${Math.round(s)}px ${family}`;
      }
    };
    fit(900, Math.min(h * 0.46, w * 0.5), '"Big Shoulders Display", Impact, sans-serif', text.toUpperCase());
    g.fillText(text.toUpperCase(), w / 2, sub ? h * 0.4 : h * 0.47);
    if (sub) {
      fit(700, Math.min(h * 0.16, w * 0.1), '"Space Mono", monospace', sub.toUpperCase());
      g.fillText(sub.toUpperCase(), w / 2, h * 0.76);
    }
  });
}

/** Etched logo plate texture. */
function etched() {
  return canvasTexture(256, 64, (g, w, h) => {
    g.fillStyle = '#c4cbd2';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#7d8893';
    g.font = '900 34px "Big Shoulders Display", Impact, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('ZENTRIX', w / 2, h / 2 + 2);
  });
}

/** Printed product pack texture (grid of label colours) used on stock boxes. */
function packs() {
  return canvasTexture(256, 256, (g) => {
    const cols = ['#e63946', '#f4a261', '#2a9d8f', '#457b9d', '#e9c46a', '#8ab17d', '#f1faee', '#b5838d'];
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        g.fillStyle = cols[(x + y * 3) % cols.length];
        g.fillRect(x * 64, y * 64, 64, 64);
        g.fillStyle = 'rgba(255,255,255,0.75)';
        g.fillRect(x * 64 + 10, y * 64 + 22, 44, 14);
        g.fillStyle = 'rgba(0,0,0,0.25)';
        g.fillRect(x * 64 + 10, y * 64 + 42, 30, 5);
      }
    }
  });
}

/** Radial contact-shadow texture for baked ground shadows. */
function contactShadow() {
  return canvasTexture(128, 128, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(20,26,34,0.55)');
    grad.addColorStop(0.6, 'rgba(20,26,34,0.18)');
    grad.addColorStop(1, 'rgba(20,26,34,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });
}

/* ---------------- shared set ---------------- */
function create() {
  const env = makeEnv();
  const T = {
    env,
    brushed: brushed(),
    spangle: spangle(),
    perforation: perforation(),
    tiles: tiles(),
    slats: slats(),
    etched: etched(),
    packs: packs(),
    contact: contactShadow(),
  };
  const clay = (color, roughness = 0.82, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });

  const M = {
    // finish-driven
    steel: new THREE.MeshStandardMaterial({ color: 0xc9ced5, metalness: 0.9, roughness: 0.3, envMap: env, envMapIntensity: 1 }),
    perf: new THREE.MeshStandardMaterial({ color: 0xc9ced5, metalness: 0.6, roughness: 0.45, map: T.perforation, envMap: env }),
    // fixed
    steelDark: new THREE.MeshStandardMaterial({ color: 0x3a434d, metalness: 0.7, roughness: 0.45, envMap: env }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xe8ecf0, metalness: 1, roughness: 0.12, envMap: env }),
    glass: new THREE.MeshStandardMaterial({
      color: 0xd7f1f5,
      metalness: 0.05,
      roughness: 0.04,
      transparent: true,
      opacity: 0.26,
      envMap: env,
      envMapIntensity: 1.4,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    glassEdge: new THREE.MeshStandardMaterial({ color: 0x8fd0db, roughness: 0.1, transparent: true, opacity: 0.6, envMap: env }),
    shutter: new THREE.MeshStandardMaterial({ color: 0xffffff, map: T.slats, metalness: 0.55, roughness: 0.45, envMap: env }),
    etched: new THREE.MeshStandardMaterial({ map: T.etched, metalness: 0.6, roughness: 0.35, envMap: env }),
    packs: clay(0xffffff, 0.7, { map: T.packs }),
    floor: clay(0xffffff, 0.75, { map: T.tiles }),
    wall: clay(0xf1ede6, 0.88),
    wallAccent: clay(0xe3e8ed, 0.86),
    ceiling: clay(0xfafafa, 0.9),
    pavement: clay(0xcfd4d9, 0.88),
    backdrop: clay(0xe9edf1, 0.95, { side: THREE.BackSide }),
    wood: clay(0xc49a6c, 0.75),
    rubber: clay(0x2b2f34, 0.85),
    white: clay(0xffffff, 0.8),
    orange: clay(0xff6a1f, 0.6),
    green: clay(0x3f8f5a, 0.82),
    pot: clay(0xb86a3c, 0.85),
    sack: clay(0xd9c9a3, 0.9),
    skin: clay(0xf0cdb4, 0.78),
    hair: clay(0x2b2420, 0.85),
    eye: clay(0x1d1a18, 0.4),
    lip: clay(0xb9665e, 0.7),
    shirt: clay(0x3f6fb0, 0.85),
    trouser: clay(0x2f3640, 0.88),
    mannequin: clay(0xeae6e0, 0.6),
    tube: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.9 }),
    contact: new THREE.MeshBasicMaterial({ map: T.contact, transparent: true, depthWrite: false }),
    blueprint: new THREE.LineBasicMaterial({ color: 0xd8ecff, transparent: true, opacity: 0.9 }),
    spark: new THREE.PointsMaterial({ color: 0xffa060, size: 0.035, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  };
  Object.values(M).forEach((m) => (m.userData.shared = true));
  Object.values(T).forEach((t) => (t.userData = { shared: true }));
  return { M, T, rbCache: new Map(), finish: { key: 'stainless', powder: 'Black' } };
}

export function acquireShared() {
  if (!shared) shared = create();
  refs += 1;
  return shared;
}

export function releaseShared() {
  refs = Math.max(0, refs - 1);
  if (refs === 0 && shared) {
    Object.values(shared.M).forEach((m) => m.dispose());
    Object.values(shared.T).forEach((t) => t.dispose());
    shared.rbCache.forEach((g) => g.dispose());
    shared = null;
    listeners.clear();
  }
}

/** Applies a metal finish to the shared steel materials (affects both viewers). */
export function applyFinish(key, powder = 'Black') {
  if (!shared) return;
  const f = finishOf(key);
  const { M, T } = shared;
  const color = key === 'powder' ? POWDER_COLORS[powder] || POWDER_COLORS.Black : f.color;
  for (const m of [M.steel, M.perf]) {
    m.color.set(color);
    m.metalness = m === M.perf ? Math.min(f.metalness, 0.6) : f.metalness;
    m.roughness = m === M.perf ? Math.max(f.roughness, 0.42) : f.roughness;
  }
  M.steel.bumpMap = f.brushed ? T.brushed : null;
  M.steel.bumpScale = 0.0016;
  M.steel.map = f.spangle ? T.spangle : null;
  M.steel.envMapIntensity = key === 'powder' ? 0.55 : key === 'ssMirror' ? 1.25 : 1;
  M.steel.needsUpdate = true;
  M.perf.needsUpdate = true;
  shared.finish = { key, powder };
  listeners.forEach((l) => l(shared.finish));
}

export function onFinishChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/* ---------------- geometry helpers ---------------- */

/** Rounded (bevelled) box, centred, cached by size. */
export function RB(w, h, d, r = 0.01) {
  const s = shared;
  const key = `${w.toFixed(4)}|${h.toFixed(4)}|${d.toFixed(4)}|${r.toFixed(4)}`;
  if (s && s.rbCache.has(key)) return s.rbCache.get(key);
  const rr = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  let geo;
  if (rr <= 0.0005) {
    geo = new THREE.BoxGeometry(w, h, d);
  } else {
    const shape = new THREE.Shape();
    const x = -w / 2 + rr;
    const y = -h / 2 + rr;
    const ww = w - 2 * rr;
    const hh = h - 2 * rr;
    const cr = rr * 0.5;
    shape.moveTo(x, y + cr);
    shape.lineTo(x, y + hh - cr);
    shape.quadraticCurveTo(x, y + hh, x + cr, y + hh);
    shape.lineTo(x + ww - cr, y + hh);
    shape.quadraticCurveTo(x + ww, y + hh, x + ww, y + hh - cr);
    shape.lineTo(x + ww, y + cr);
    shape.quadraticCurveTo(x + ww, y, x + ww - cr, y);
    shape.lineTo(x + cr, y);
    shape.quadraticCurveTo(x, y, x, y + cr);
    geo = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(d - 2 * rr, 0.0001),
      bevelEnabled: true,
      bevelThickness: rr,
      bevelSize: rr,
      bevelSegments: 2,
      curveSegments: 3,
    });
    geo.translate(0, 0, -(d - 2 * rr) / 2);
    geo.computeVertexNormals();
  }
  geo.userData.shared = true;
  if (s) s.rbCache.set(key, geo);
  return geo;
}

/** Mesh helper. */
export function mesh(geo, mat, x = 0, y = 0, z = 0, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

const _up = new THREE.Vector3(0, 1, 0);
/** Round bar between two points. */
export function bar(a, b, r, mat, segs = 10) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(r, r, len, segs, 1);
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(_up, dir.normalize());
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Square bar (box) between two points. */
export function sqBar(a, b, s, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(RB(s, len, s, s * 0.2), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(_up, dir.normalize());
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Baked contact shadow plane. */
export function contactShadowPlane(w, d, y = 0.002) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), shared.M.contact);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.renderOrder = 1;
  return m;
}

/** Dispose everything in a subtree that is not shared. */
export function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      if (m.userData?.shared) continue;
      for (const k of ['map', 'alphaMap', 'bumpMap', 'emissiveMap']) {
        if (m[k] && !m[k].userData?.shared) m[k].dispose();
      }
      m.dispose();
    }
  });
}

export function getShared() {
  return shared;
}
