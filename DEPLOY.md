# Deploying THE MALL on Cloudflare

Two Cloudflare projects built from this repo, sharing ONE D1 database (`themall`):

| Project (Worker) | Config | Site | Data |
| --- | --- | --- | --- |
| `isales` | `wrangler.isales.jsonc` | `isales/` | `/api/isales/*` (users, units, plans, settings) |
| `icatalog` | `wrangler.icatalog.jsonc` | repo root files | `GET /api/data` (derived from the iSALES dashboard; no admin panel of its own) |

Each project: build command `npm run build`, deploy command `npx wrangler deploy -c wrangler.<name>.jsonc`.
Secret `ADMIN_PASSWORD` on the `isales` project = first-time setup key (and signs sessions). First time only: open `https://<isales host>/setup.html`.

Known limits: no email sending yet, uploaded photos live in the D1 document (~2 MB) until R2, sync by polling every 5 s.

<!-- deploy trigger test 2026-12-21 -->
