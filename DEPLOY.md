# Deploying THE MALL (iCATALOG + iSALES) on Cloudflare

One Cloudflare Worker serves both tools and the shared data:

- `/icatalog/` — iCATALOG (files in the repo root)
- `/isales/` — iSALES (folder `isales/`)
- `/api/*` — shared data in a D1 database: iSALES users/units/plans/settings, iCATALOG catalog data. iCATALOG reads units, status, area, prices and plans from the iSALES dashboard.

Build: `npm run build` (assembles `dist/`). Deploy: `npm run deploy` or Cloudflare "Workers Builds" connected to this repo
(build command `npm run build`, deploy command `npx wrangler deploy`).

Required secret: `ADMIN_PASSWORD` (iSALES first-time setup key; also signs login sessions).
First time only: open `/isales/setup.html`, enter the key, and create the admin account.

Known limits (next steps): no real email sending (forgot-password / email-change codes), uploaded photos live inside the D1 document (about 2 MB total) until R2 is enabled, near-real-time sync is by polling every 5 s.
