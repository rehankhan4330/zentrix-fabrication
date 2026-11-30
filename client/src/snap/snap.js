/**
 * Development-only snapshot renderer (loaded by /snap.html, used by scripts/snapCards.mjs).
 * Renders one model with the real hero viewer (same renderer, lights, materials and builders) on a
 * transparent background and returns a PNG data URL:
 *
 *   await window.__snap({ model: 'rack' | 'counter' | 'grill' | 'glass' | 'steel', steel, w, h,
 *                         finish, rotY, distScale, scale })
 *
 * With no distScale / rotY it reproduces the live hero viewer's first frame (used for the poster).
 */
import { HeroViewer, FRAMING } from '../three/HeroViewer.js';
import { applyFinish } from '../three/materials.js';
import { buildRack } from '../three/builders/rack.js';
import { buildCounter } from '../three/builders/counter.js';
import { buildGrill } from '../three/builders/grill.js';
import { buildGlass } from '../three/builders/glass.js';
import { buildSteelItem, STEEL_FRAMING } from '../three/builders/steel.js';

const SHOP_MODELS = { rack: buildRack, counter: buildCounter, grill: () => buildGrill('straight'), glass: buildGlass };

window.__snap = async ({ model = 'rack', steel = 'railing', w = 640, h = 400, finish, rotY = -0.5, distScale = 1, scale = 2 } = {}) => {
  const host = document.getElementById('host');
  host.style.width = `${w}px`;
  host.style.height = `${h}px`;
  const v = new HeroViewer(host);
  try {
    v.reduce = true; // no assembly pop-in, sparks or turntable: the model is shown complete
    v.renderer.setPixelRatio(scale);
    v.resize();
    applyFinish(finish || (model === 'steel' ? 'ssMirror' : 'stainless'));
    const isSteel = model === 'steel';
    const group = isSteel ? buildSteelItem(steel) : (SHOP_MODELS[model] || buildRack)();
    const base = isSteel ? STEEL_FRAMING[steel] : FRAMING[model];
    v.useModel(group, { ...base, dist: base.dist * distScale }, false);
    v.rotY = rotY;
    v.pivot.rotation.set(0, rotY, 0);
    v.renderer.render(v.scene, v.camera);
    // read the pixels in the same task as the render (no preserveDrawingBuffer needed)
    return v.renderer.domElement.toDataURL('image/png');
  } finally {
    v.dispose();
  }
};
window.__snapReady = true;
