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

export const POWDER_COLORS = {
  Black: '#24282d',
  Red: '#b3262a',
  Blue: '#1f4f8f',
  Grey: '#7b848e',
  Orange: '#ff6a1f',
};
