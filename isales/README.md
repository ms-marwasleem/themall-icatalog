# iSALES (prototype — phase 1)

Sales-staff tool for a real-estate project. Static ES modules, no build step. Runs with `python3 -m http.server` inside this folder.

- `css/` — iSALES design system: `tokens.css` (every colour/size/radius, per theme) → `base.css` → `ui/*` (one file per tool component) → `pdf.css` → `dash/*` (one file per dashboard component) → `system.css`. No literal sizes/colours outside `tokens.css` (checked by `node scripts/check-tokens.mjs`, part of `npm test`). Full rules: `STYLE.md`. Independent from iCATALOG's styling.
- `js/ui/palette.js` — the only way code reads a colour (`col('--token')` / `v('token')`).
- `js/core/` — pure business logic (pricing, payment plans, permissions, calculator filters). No DOM.
- `js/data/` — mock project data (same shape the shared dashboard will serve).
- `js/ui/` — screens and components.  `js/store.js` — state.  `js/i18n.js` — AR/EN.
- Unit shapes come from the existing iCATALOG floor-plan masks (`assets/plans`, `assets/plan-bg`).

Phase 1 uses local mock data; dashboard API, live sync, login and offline caching come in later phases.

## Dashboard (phase 2)
`js/data/db.js` is the single data layer (users, permissions, units, plans, custom-plan rules, audit log, discount approvals, edit conflicts). It persists to localStorage and syncs between open tabs; each function maps to a future Cloudflare API endpoint. UI lives in `js/ui/dash/` (one file per page). Demo logins: admin/admin123, ahmed/1234 (manager), sara/1234 (rep). Passwords are plain text in the demo only; the server will store hashes and send the reset / email-change codes by email.

## Deploy (static, no build)
The whole app is this folder. No build command; publish directory = `isales/`.
- GitHub Pages: served at `/isales/` next to iCATALOG once merged to `main`.
- Cloudflare Pages: Root directory `isales`, Build command empty, Output directory `/`. `_headers` is applied only there.
`sw.js` precaches every file listed in `FILES` — **when you add/remove a file under isales/, update that list and bump `VERSION`.**
Installable PWA: manifest + icons in `icons/`, service worker for offline.
