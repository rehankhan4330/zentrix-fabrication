/**
 * Hero 3D model viewer: turntable, drag-rotate, assembly pop-in, sparks, blueprint wireframe,
 * model tabs, grill designs, finish switcher. IntersectionObserver-gated render loop,
 * ResizeObserver, pixel ratio capped at 2.
 *
 * INTERIM implementation (reference/index.html was not available). Public API used by React:
 *   new HeroViewer(hostEl, { onInteract })  .apply(state)  .dispose()
 */
import * as THREE from 'three';
import { acquireShared, releaseShared, applyFinish, disposeTree } from './materials.js';
import { buildRack } from './builders/rack.js';
import { buildCounter } from './builders/counter.js';
import { buildGrill } from './builders/grill.js';
import { buildGlass } from './builders/glass.js';

export const FRAMING = {
  rack: { target: [0, 1.0, 0], dist: 4.3, swing: false },
  counter: { target: [0, 0.5, 0], dist: 4.1, swing: false },
  grill: { target: [0, 1.15, 0], dist: 3.6, swing: true },
  glass: { target: [0, 1.05, 0], dist: 4.6, swing: true },
};

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return Boolean(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

const easeOutBack = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

export class HeroViewer {
  /**
   * @param {{ onInteract?: Function, assembleFirst?: boolean }} opts  assembleFirst: false shows the first
   *   model complete at once (it replaces a poster image of the same model, so nothing jumps).
   */
  constructor(host, { onInteract, assembleFirst = true } = {}) {
    this.assembleFirst = assembleFirst;
    this.modelCount = 0;
    if (!webglAvailable()) throw new Error('WebGL not available');
    this.host = host;
    this.onInteract = onInteract;
    this.reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.state = {};
    this.shared = acquireShared();

    // Phones / touch devices: lower pixel ratio and a small shadow map (the ground is shadow-only, so it stays on).
    const small = window.innerWidth < 768 || window.matchMedia('(pointer: coarse)').matches;
    this.small = small;
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.25 : 1.5));
    r.outputEncoding = THREE.sRGBEncoding;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.setClearColor(0x000000, 0);
    r.domElement.setAttribute('aria-hidden', 'true');
    host.appendChild(r.domElement);
    this.renderer = r;

    const scene = new THREE.Scene();
    this.scene = scene;
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.05, 50);

    const hemi = new THREE.HemisphereLight(0xffffff, 0xc4ccd5, 0.75);
    const key = new THREE.DirectionalLight(0xffffff, 1.25);
    key.position.set(-3, 6, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(small ? 512 : 1024, small ? 512 : 1024);
    key.shadow.camera.left = -3;
    key.shadow.camera.right = 3;
    key.shadow.camera.top = 3;
    key.shadow.camera.bottom = -3;
    key.shadow.radius = 4;
    key.shadow.bias = -0.0005;
    const fill = new THREE.DirectionalLight(0xffe2cc, 0.35);
    fill.position.set(4, 2, -2);
    scene.add(hemi, key, fill);

    const ground = new THREE.Mesh(new THREE.CircleGeometry(4, 48), new THREE.ShadowMaterial({ opacity: 0.13 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    this.ground = ground;

    this.pivot = new THREE.Group();
    scene.add(this.pivot);
    // no model yet (steel objects load asynchronously): nothing to assemble until one arrives
    this.parts = [];
    this.assembleT = 99;
    this.edges = null;
    this.edgeCache = new Map();

    this.initSparks();

    this.rotY = -0.5;
    this.rotVel = 0;
    this.tilt = 0;
    this.lastInteract = -10;
    this.time = 0;
    this.visible = true;
    this.raf = 0;
    this.last = performance.now();

    this.bindPointer();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.io = new IntersectionObserver((e) => {
      this.visible = e.some((x) => x.isIntersecting);
      if (this.visible) this.start();
    });
    this.io.observe(host);
    this.onVis = () => !document.hidden && this.start();
    document.addEventListener('visibilitychange', this.onVis);
    this.resize();
    this.start();
  }

  /* ---------- state from React ---------- */
  apply(s) {
    const prev = this.state;
    this.state = { ...s };
    // steel works objects use their own stainless finish; shop models the shop finish
    const fin = (x) => (x.model === 'steel' ? x.steelFinish : x.finish);
    if (fin(s) !== fin(prev) || s.powder !== prev.powder) applyFinish(fin(s), s.powder);
    if (
      s.model !== prev.model ||
      (s.model === 'grill' && s.grill !== prev.grill) ||
      (s.model === 'steel' && s.steel !== prev.steel)
    ) {
      this.setModel(s.model, s.grill, s.steel);
    }
    if (s.blueprint !== prev.blueprint) this.setBlueprint(s.blueprint);
    this.start();
  }

  setModel(key, grill, steel) {
    const tok = (this.modelTok = (this.modelTok || 0) + 1);
    if (key === 'steel') {
      // steel objects are their own chunk, loaded the first time one is opened
      import('./builders/steel.js')
        .then(({ buildSteelItem, STEEL_FRAMING }) => {
          if (this.disposed || tok !== this.modelTok) return;
          this.useModel(buildSteelItem(steel), STEEL_FRAMING[steel] || STEEL_FRAMING.railing);
          this.start();
        })
        .catch((err) => console.warn('[3D] steel model could not load:', err?.message));
      return;
    }
    const build = { rack: buildRack, counter: buildCounter, grill: () => buildGrill(grill), glass: buildGlass }[key] || buildRack;
    this.useModel(build(), FRAMING[key] || FRAMING.rack, this.modelCount > 0 || this.assembleFirst);
  }

  /** Replaces the shown model (old one fully disposed). Also used by ConfiguratorViewer. */
  useModel(group, frame, animate = true) {
    this.modelCount += 1;
    if (this.model) {
      this.pivot.remove(this.model);
      disposeTree(this.model);
    }
    this.clearEdges();
    this.model = group;
    this.pivot.add(this.model);
    this.frame = frame;
    this.placeCamera();
    this.prepareAssembly(animate);
    if (this.state.blueprint) this.setBlueprint(true);
  }

  placeCamera() {
    const { target, dist } = this.frame;
    const aspect = this.camera.aspect || 1;
    const d = dist * (aspect < 1 ? 1.35 / Math.max(aspect, 0.6) : 1);
    this.camera.position.set(target[0], target[1] + d * 0.28, d);
    this.camera.lookAt(target[0], target[1], target[2]);
  }

  /* ---------- assembly pop-in + sparks ---------- */
  prepareAssembly(animate = true) {
    const skip = this.reduce || !animate;
    const parts = [];
    this.model.traverse((o) => {
      if (o === this.model) return;
      if (o.parent === this.model || (o.parent?.parent === this.model && !o.userData.noBlueprint)) {
        if (o.isMesh || o.isInstancedMesh) parts.push(o);
      }
    });
    parts.sort((a, b) => a.position.y - b.position.y);
    this.parts = parts.map((o, i) => ({
      o,
      y: o.position.y,
      s: o.scale.clone(),
      delay: skip ? 0 : (i / Math.max(1, parts.length)) * 1.1,
      done: skip,
    }));
    this.assembleT = skip ? 99 : 0;
    if (!skip) this.parts.forEach((p) => p.o.scale.setScalar(0.0001));
  }

  stepAssembly(dt) {
    if (this.assembleT > 3) return false;
    this.assembleT += dt;
    const tmp = new THREE.Vector3();
    for (const p of this.parts) {
      const t = THREE.MathUtils.clamp((this.assembleT - p.delay) / 0.45, 0, 1);
      const e = t <= 0 ? 0.0001 : easeOutBack(t);
      p.o.scale.copy(p.s).multiplyScalar(Math.max(0.0001, e));
      p.o.position.y = p.y + (1 - Math.min(1, t)) * 0.35;
      if (t >= 1 && !p.done) {
        p.done = true;
        p.o.position.y = p.y;
        if (Math.random() < 0.35) {
          p.o.getWorldPosition(tmp);
          this.burst(tmp, 5);
        }
      }
    }
    return true;
  }

  initSparks() {
    const N = 120;
    this.sparkPos = new Float32Array(N * 3);
    this.sparkVel = new Float32Array(N * 3);
    this.sparkLife = new Float32Array(N);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    this.sparks = new THREE.Points(geo, this.shared.M.spark);
    this.sparks.frustumCulled = false;
    this.sparkIdx = 0;
    this.scene.add(this.sparks);
    for (let i = 0; i < N; i++) this.sparkPos[i * 3 + 1] = -100;
  }

  burst(at, n) {
    if (this.reduce) return;
    const N = this.sparkLife.length;
    for (let k = 0; k < n; k++) {
      const i = this.sparkIdx++ % N;
      this.sparkPos.set([at.x, at.y, at.z], i * 3);
      this.sparkVel.set([(Math.random() - 0.5) * 1.6, Math.random() * 1.6 + 0.4, (Math.random() - 0.5) * 1.6], i * 3);
      this.sparkLife[i] = 0.5 + Math.random() * 0.4;
    }
  }

  stepSparks(dt) {
    let alive = false;
    for (let i = 0; i < this.sparkLife.length; i++) {
      if (this.sparkLife[i] <= 0) continue;
      alive = true;
      this.sparkLife[i] -= dt;
      this.sparkVel[i * 3 + 1] -= 4.5 * dt;
      for (let a = 0; a < 3; a++) this.sparkPos[i * 3 + a] += this.sparkVel[i * 3 + a] * dt;
      if (this.sparkLife[i] <= 0) this.sparkPos[i * 3 + 1] = -100;
    }
    this.sparks.geometry.attributes.position.needsUpdate = true;
    return alive;
  }

  /* ---------- blueprint ---------- */
  setBlueprint(on) {
    if (!this.model) return;
    if (on && !this.edges) this.buildEdges();
    this.model.visible = !on;
    if (this.edges) this.edges.visible = on;
    this.ground.visible = !on;
    this.sparks.visible = !on;
  }

  buildEdges() {
    const g = new THREE.Group();
    // finish any running assembly so edges use the final transforms
    for (const p of this.parts || []) {
      p.o.scale.copy(p.s);
      p.o.position.y = p.y;
      p.done = true;
    }
    this.assembleT = 99;
    this.pivot.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(this.pivot.matrixWorld).invert();
    const M = this.shared.M;
    this.model.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh) return;
      let p = o;
      while (p && p !== this.model) {
        if (p.userData.noBlueprint) return;
        p = p.parent;
      }
      let eg = this.edgeCache.get(o.geometry);
      if (!eg) {
        eg = new THREE.EdgesGeometry(o.geometry, 25);
        this.edgeCache.set(o.geometry, eg);
      }
      const line = new THREE.LineSegments(eg, M.blueprint);
      line.matrixAutoUpdate = false;
      // parts may be mid-assembly; use their final transform
      line.matrix.multiplyMatrices(inv, o.matrixWorld);
      g.add(line);
    });
    this.edges = g;
    this.pivot.add(g);
  }

  clearEdges() {
    if (this.edges) {
      this.pivot.remove(this.edges);
      this.edges = null;
    }
    this.edgeCache.forEach((e) => e.dispose());
    this.edgeCache.clear();
  }

  /* ---------- input ---------- */
  bindPointer() {
    const el = this.renderer.domElement;
    let down = false;
    let lx = 0;
    let ly = 0;
    this.onDown = (e) => {
      down = true;
      lx = e.clientX;
      ly = e.clientY;
      this.rotVel = 0;
      this.interact();
    };
    this.onMove = (e) => {
      if (!down) return;
      const dx = e.clientX - lx;
      const dy = e.clientY - ly;
      lx = e.clientX;
      ly = e.clientY;
      this.rotY += dx * 0.009;
      this.rotVel = dx * 0.009 * 30;
      if (e.pointerType === 'mouse') this.tilt = THREE.MathUtils.clamp(this.tilt + dy * 0.004, -0.25, 0.35);
      this.lastInteract = this.time;
      this.start();
    };
    this.onUp = () => {
      down = false;
    };
    el.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
  }

  interact() {
    this.lastInteract = this.time;
    this.onInteract?.();
  }

  /* ---------- loop ---------- */
  resize() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.frame) this.placeCamera();
    this.start();
  }

  start() {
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

    let busy = this.stepAssembly(dt);
    busy = this.stepSparks(dt) || busy;

    const idle = this.time - this.lastInteract > 2.5;
    if (!this.reduce && idle) {
      if (this.frame?.swing) {
        this.swingT = (this.swingT || 0) + dt;
        const target = Math.sin(this.swingT * 0.45) * 0.55;
        this.rotY += (target - this.rotY) * (1 - Math.exp(-dt * 1.5));
      } else {
        this.rotY += dt * 0.28;
      }
      busy = true;
    } else if (Math.abs(this.rotVel) > 0.001) {
      this.rotY += this.rotVel * dt;
      this.rotVel *= Math.exp(-dt * 4);
      busy = true;
    }
    this.pivot.rotation.y = this.rotY;
    this.pivot.rotation.x = this.tilt * 0.5;

    this.renderer.render(this.scene, this.camera);
    if (this.visible && !document.hidden && (busy || !this.reduce)) this.raf = requestAnimationFrame(this.tick);
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.io.disconnect();
    document.removeEventListener('visibilitychange', this.onVis);
    this.renderer.domElement.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
    this.clearEdges();
    disposeTree(this.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
    this.renderer.domElement.remove();
    releaseShared();
  }
}
