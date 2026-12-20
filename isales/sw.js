// Speeds up loading: heavy static files (photos, plans, fonts, libraries) are kept on the device after the first visit.
// Code (js/css/html) is always fetched fresh when online and falls back to the saved copy offline, so updates are never stale.
const CACHE = 'isales-static-v1', HEAVY = /\/(assets|vendor)\//;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || !r.url.startsWith(self.location.origin)) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(r);
    if (hit && HEAVY.test(r.url)) return hit;
    try { const res = await fetch(r); if (res.ok) c.put(r, res.clone()); return res; } catch (err) { if (hit) return hit; throw err; }
  }));
});
