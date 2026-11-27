/**
 * "Design your rack" viewer. Same renderer, lights, turntable, drag-rotate and shared materials
 * as the hero viewer (it extends HeroViewer); only the model comes from buildConfiguredRack.
 *
 * React API:  new ConfiguratorViewer(hostEl, { onInteract })
 *             .apply({ shop, lengthFt, shelves, finish, powder })   .dispose()
 */
import { HeroViewer } from './HeroViewer.js';
import { applyFinish } from './materials.js';
import { buildConfiguredRack } from './builders/rack.js';

const FT = 0.3048;

export class ConfiguratorViewer extends HeroViewer {
  apply(cfg) {
    const prev = this.cfg || {};
    this.cfg = { ...cfg };
    if (cfg.finish !== prev.finish || cfg.powder !== prev.powder) applyFinish(cfg.finish, cfg.powder);
    if (cfg.shop !== prev.shop || cfg.lengthFt !== prev.lengthFt || cfg.shelves !== prev.shelves) {
      const lengthM = cfg.lengthFt * FT;
      const frame = { target: [0, 1.05, 0], dist: Math.max(4.3, lengthM * 1.55 + 1.6), swing: false };
      // assembly pop-in only the first time; slider changes swap the rack instantly
      this.useModel(buildConfiguredRack({ shop: cfg.shop, lengthM, shelves: cfg.shelves }), frame, !prev.shop);
    }
    this.start();
  }
}
