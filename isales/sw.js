// iSALES service worker: keeps the whole app on the device so it opens offline.
// Strategy: files are saved on first visit; afterwards they open instantly from the device
// A new deploy changes this file; updater.js (in the page) notices it and refreshes the app at a safe moment.
// Bump VERSION when you want every device to drop old files at once.
const VERSION = 'isales-v28';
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
 "js/inquiries.js",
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
 "js/ui/dash/inquiries.js",
 "js/ui/dash/custom.js",
 "js/ui/dash/dt.js",
 "js/ui/dash/employees.js",
 "js/ui/dash/fields.js",
 "js/ui/dash/index.js",
 "js/ui/dash/links.js",
 "js/ui/dash/locations.js",
 "js/ui/dash/statsboard.js",
 "js/ui/dash/layout.js",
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

// Shell (page + code + icons) is saved at install so the app opens instantly from the device, with no network wait.
// Heavy files (photos, plans, fonts, libraries) live in one persistent cache that survives deploys, so an update never re-downloads them.
// Every deploy changes this file (VERSION = hash), which makes devices fetch the new shell once; the app then opens from the device.
const SHELL = /^(\.\/|index\.html|updater\.js|manifest\.json|sw\.js|css\/|js\/|icons\/|setup\.html)/;
const ASSETS = 'isales-assets-v1';
const HEAVY = /(^|\/)(assets|vendor|img)\//; // img/ = project photos uploaded from the dashboard (never change for a given id)
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    let shellFailed = 0;
    await Promise.all(FILES.filter(f => SHELL.test(f)).map(async f => {
      try { const r = await fetch(f, { cache: 'reload' }); if (!r.ok || r.redirected) throw new Error(r.status); await cache.put(f, r); }
      catch (err) { shellFailed++; }
    }));
    if (shellFailed) throw new Error('shell incomplete'); // retry on the next visit instead of installing a broken copy
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== ASSETS && k.startsWith('isales')).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// The page asks (when idle, after the first screen) to save every heavy file for offline use; only missing ones are downloaded.
self.addEventListener('message', e => {
  if (e.data !== 'precache') return;
  e.waitUntil((async () => {
    const cache = await caches.open(ASSETS), todo = [];
    for (const f of FILES.filter(f => HEAVY.test(f))) if (!(await cache.match(f))) todo.push(f);
    for (let i = 0; i < todo.length; i += 4) await Promise.all(todo.slice(i, i + 4).map(async f => { try { const r = await fetch(f); if (r.ok && !r.redirected) await cache.put(f, r); } catch (err) {} }));
  })());
});

// Notifications (Web Push): the server sends { title, body, tab, tag, badge }; tapping one opens the app on the page it is about.
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil((async () => {
    if (d.badge != null && self.navigator.setAppBadge) { try { d.badge > 0 ? await self.navigator.setAppBadge(d.badge) : await self.navigator.clearAppBadge(); } catch (err) {} }
    await self.registration.showNotification(d.title || 'iSALES', { body: d.body || '', tag: d.tag || undefined, icon: 'icons/icon-192-v2.png', badge: 'icons/icon-192-v2.png', dir: 'rtl', lang: 'ar', data: { tab: d.tab || 'clients' } });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const tab = e.notification.data?.tab || 'clients';
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }), w = wins.find(x => 'focus' in x);
    if (w) { await w.focus(); w.postMessage({ type: 'isales:gotab', tab }); return; }
    await self.clients.openWindow('./?gotab=' + encodeURIComponent(tab));
  })());
});

// Everything is answered from the device first (instant, works offline); only files not saved yet go to the network.
self.addEventListener('fetch', e => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname === '/version.json' || u.pathname.startsWith('/s/')) return;
  const heavy = HEAVY.test(u.pathname);
  e.respondWith((async () => {
    const cache = await caches.open(heavy ? ASSETS : VERSION);
    const hit = await cache.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' && /^\/(index\.html)?$/.test(u.pathname) ? await (await caches.open(VERSION)).match('index.html') : null);
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok && !res.redirected) cache.put(req, res.clone());
      return res;
    } catch (err) {
      return req.mode === 'navigate' ? (await (await caches.open(VERSION)).match('index.html')) || Response.error() : Response.error();
    }
  })());
});
