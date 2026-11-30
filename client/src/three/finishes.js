/**
 * Metal finishes (pure data, no three.js import, so UI can use it without loading the 3D chunk).
 * metalness / roughness are applied to the shared steel material in materials.js.
 */
export const FINISHES = {
  stainless: { label: 'Stainless steel', short: 'Stainless', color: '#c9ced5', metalness: 0.92, roughness: 0.3, brushed: true },
  aluminium: { label: 'Aluminium', short: 'Aluminium', color: '#d9dde2', metalness: 0.85, roughness: 0.42, brushed: true },
  powder: { label: 'Powder-coated steel', short: 'Powder-coated', color: null, metalness: 0.25, roughness: 0.58, brushed: false },
  mild: { label: 'Mild steel (uncoated)', short: 'Mild steel', color: '#5d6166', metalness: 0.72, roughness: 0.62, brushed: true },
  gi: { label: 'Galvanised steel (GI)', short: 'GI', color: '#aab3ba', metalness: 0.78, roughness: 0.46, brushed: false, spangle: true },
};

export const FINISH_ORDER = ['stainless', 'aluminium', 'powder', 'mild', 'gi'];

/**
 * Steel works items (railings, trolley, SS table, food cart) are stainless steel only.
 * Same shared material as the shop finishes, with three surface treatments.
 */
export const STEEL_FINISHES = {
  ssMirror: { label: 'SS mirror polish', short: 'Mirror polish', color: '#dfe3e8', metalness: 1, roughness: 0.1, brushed: false },
  ssBrushed: { label: 'SS brushed', short: 'Brushed', color: '#c9ced5', metalness: 0.92, roughness: 0.3, brushed: true },
  ssSatin: { label: 'SS satin', short: 'Satin', color: '#c2c7ce', metalness: 0.85, roughness: 0.48, brushed: false },
};
export const STEEL_FINISH_ORDER = ['ssMirror', 'ssBrushed', 'ssSatin'];

/** Finish data by key (shop or steel finish). */
export const finishOf = (key) => FINISHES[key] || STEEL_FINISHES[key] || FINISHES.stainless;

export const POWDER_COLORS = {
  Black: '#24282d',
  Red: '#b3262a',
  Blue: '#1f4f8f',
  Grey: '#7b848e',
  Orange: '#ff6a1f',
};
