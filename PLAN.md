# Plan — Zentrix Fabrication website

Monorepo: `client/` (React 18 + Vite, three@0.128.0) and `server/` (Express + MongoDB).

| Phase | What | Status |
|---|---|---|
| 0 | Read `reference/index.html`, plan, decisions, check tools | **Reference missing.** Node 24 / npm 11 found; no local MongoDB → dev fallback (mongodb-memory-server) |
| 1 | Scaffold, install, configs, `.gitignore`, `.env` + `.env.example` | Done |
| 2 | Static sections + styles + content + routing | Done from the brief. **Re-check against the reference** |
| 3 | 3D port (materials, builders, shops, HeroViewer, ShopWalk) | **Interim** working version from the brief. Exact port waits for the reference |
| 4 | Backend, validation, security, seed script, tests | Done (22 tests pass) |
| 5 | Quote form, settings, gallery, floating WhatsApp, tracking, landing pages | Done |
| 6 | Admin panel | Done |
| 7 | SEO files, a11y, performance, responsive, README, CLIENT-TODO | Done (Lighthouse not run, see README) |
| 8 | QA: build, server, API smoke test, browser check | Done |

## When `reference/index.html` arrives
1. Read it fully.
2. Replace the token values in `client/src/styles/tokens.css` and the component CSS with the reference CSS (port, don't redesign).
3. Compare all copy with `client/src/content/site.js`.
4. Port the reference script into `client/src/three/` keeping the public API used by React:
   - `new HeroViewer(host, { onInteract })`, `.apply({ model, grill, blueprint, finish, powder })`, `.dispose()`
   - `new ShopWalk(host, { onState, onInteract })`, `.setShop() .toggleShutter() .goTo() .setMove() .nudge() .zoom() .setFullscreen() .dispose()`
5. Delete the INTERIM notes in those files.
