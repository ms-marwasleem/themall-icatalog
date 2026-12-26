// iSALES service worker: keeps the whole app on the device so it opens offline.
// Strategy: files are saved on first visit; afterwards they open instantly from the device
// and are refreshed quietly in the background when online (new version shows on next open).
// Bump VERSION when you want every device to drop old files at once.
const VERSION = 'isales-v25';
const FILES = [
 "./",
 "assets/fonts/Alexandria-200.ttf",
 "assets/fonts/Alexandria-300.ttf",
 "assets/fonts/Alexandria-400.ttf",
 "assets/fonts/Alexandria-500.ttf",
 "assets/fonts/Alexandria-600.ttf",
 "assets/fonts/Marcellus-400.ttf",
 "assets/photos/1.webp",
 "assets/photos/2.webp",
 "assets/photos/3.webp",
 "assets/photos/4.webp",
 "assets/photos/5.webp",
 "assets/photos/6.webp",
 "assets/photos/7.webp",
 "assets/photos/8.webp",
 "assets/photos/9.webp",
 "assets/photos/cover.webp",
 "assets/photos/map.webp",
 "assets/plan-bg/1.webp",
 "assets/plan-bg/G.webp",
 "assets/plans/F-01.png",
 "assets/plans/F-02.png",
 "assets/plans/F-03.png",
 "assets/plans/F-04.png",
 "assets/plans/F-05.png",
 "assets/plans/F-06.png",
 "assets/plans/F-07.png",
 "assets/plans/F-08.png",
 "assets/plans/F-09.png",
 "assets/plans/F-10.png",
 "assets/plans/F-11.png",
 "assets/plans/F-12.png",
 "assets/plans/F-13.png",
 "assets/plans/F-14.png",
 "assets/plans/G-01.png",
 "assets/plans/G-02.png",
 "assets/plans/G-03.png",
 "assets/plans/G-04.png",
 "assets/plans/G-05.png",
 "assets/plans/G-06.png",
 "assets/plans/G-07.png",
 "assets/plans/G-08.png",
 "assets/plans/G-09.png",
 "assets/plans/G-10.png",
 "assets/plans/G-11.png",
 "assets/plans/G-12.png",
 "css/app.css",
 "css/base.css",
 "css/dash.css",
 "css/fonts.css",
 "css/pdf.css",
 "css/tokens.css",
 "icons/apple-touch-icon-v2.png",
 "icons/icon-192-v2.png",
 "icons/icon-512-v2.png",
 "icons/icon-maskable-512-v2.png",
 "index.html",
 "js/app.js",
 "js/clients.js",
 "js/core/date.js",
 "js/core/filters.js",
 "js/core/format.js",
 "js/core/permissions.js",
 "js/core/plan.js",
 "js/core/planrows.js",
 "js/core/pricing.js",
 "js/core/text.js",
 "js/data/db.js",
 "js/data/themall.project.js",
 "js/data/themall.units.js",
 "js/data/units-geometry.js",
 "js/i18n.js",
 "js/share/calc.js",
 "js/share/doc.js",
 "js/store.js",
 "js/track.js",
 "js/sync.js",
 "js/ui/account.js",
 "js/ui/auth.js",
 "js/ui/comparison.js",
 "js/ui/compass.js",
 "js/ui/dash/approvals.js",
 "js/ui/dash/audit.js",
 "js/ui/dash/clients.js",
 "js/ui/dash/custom.js",
 "js/ui/dash/dt.js",
 "js/ui/dash/employees.js",
 "js/ui/dash/fields.js",
 "js/ui/dash/index.js",
 "js/ui/dash/links.js",
 "js/ui/dash/locations.js",
 "js/ui/dash/overview.js",
 "js/ui/dash/pie.js",
 "js/ui/dash/plans.js",
 "js/ui/dash/ppm.js",
 "js/ui/dash/phonecell.js",
 "js/ui/dash/profile.js",
 "js/ui/dash/project.js",
 "js/ui/dash/stats.js",
 "js/ui/dash/strings.js",
 "js/ui/dash/table.js",
 "js/ui/dash/units.js",
 "js/ui/dialog.js",
 "js/ui/dom.js",
 "js/ui/icons.js",
 "js/ui/install.js",
 "js/ui/panels.js",
 "js/ui/phone.js",
 "js/ui/planThumb.js",
 "js/ui/planView.js",
 "js/ui/planinfo.js",
 "js/ui/screens.js",
 "js/ui/xlsx.js",
 "manifest.json",
 "setup.html",
 "vendor/html2canvas.min.js",
 "vendor/jspdf.umd.min.js"
];

// Files are saved one by one: a single missing file must never stop the whole install (that was the offline bug:
// "_headers" is not served by Cloudflare Workers, so cache.addAll() failed and the service worker never installed).
// Only the shell (page + code) has to succeed; photos/plans/fonts are saved on a best-effort basis.
const SHELL = /^(\.\/|index\.html|manifest\.json|sw\.js|css\/|js\/|icons\/)/;
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    let shellFailed = 0;
    await Promise.all(FILES.map(async f => {
      try { const r = await fetch(f, { cache: 'reload' }); if (!r.ok || r.redirected) throw new Error(r.status); await cache.put(f, r); }
      catch (err) { if (SHELL.test(f)) shellFailed++; }
    }));
    if (shellFailed) throw new Error('shell incomplete'); // retry on the next visit instead of installing a broken copy
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const HEAVY = /\/(assets|vendor)\//;
const withTimeout = (p, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('slow')), ms); p.then(v => { clearTimeout(t); ok(v); }, v => { clearTimeout(t); no(v); }); });
// Heavy files (photos, plans, fonts, libraries): from the device first. Code (html/js/css): network first (4 s, so a weak signal never hangs) then the saved copy.
self.addEventListener('fetch', e => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname.startsWith('/s/')) return;
  e.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit && HEAVY.test(u.pathname)) return hit;
    try {
      const res = await withTimeout(fetch(req), hit ? 4000 : 20000);
      if (res.ok && !res.redirected) cache.put(req, res.clone());
      return res;
    } catch (err) {
      return hit || (req.mode === 'navigate' ? (await cache.match('index.html')) || (await cache.match('./')) || Response.error() : Response.error());
    }
  }));
});
