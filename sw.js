/**
 * TheMall iCatalog — Service Worker
 * ===================================
 * Strategy:
 *  • data.json / API  : Network First → fallback to cache (always fresh data)
 *  • All other assets : Cache First   → fallback to network
 */

const CACHE_NAME    = 'thamall-v44'; // Bumped cache name to force active update to v44
const DATA_URL      = './data.json';
const API_URL       = './api/data';
const API_FUNCTIONS_URL = './.netlify/functions/data';

// All catalog assets to pre-cache immediately on install
const PRECACHE_ASSETS = [
    './',
    './landpage.html',
    './index.html',
    './cover.html',
    './developer.html',
    './mall.html',
    './location.html',
    './plans.html',
    './contacts.html',
    './end.html',
    './global.css',
    './global.js',
    './nav.css',
    './nav.js',
    './developer.css',
    './database.js',
    './manifest.json',
    './g-floor.html',
    './1st-floor.html',
    './floor.css',
    './floor.js',
    './1st-floor.css',
    './1st-floor.js',
    './data.json',
    './icons/icon-192.webp',
    './icons/icon-512.webp',
    './assets/floor_plans/units/g-floor-bg.webp',
    './assets/floor_plans/units/1st-floor-bg.webp',
    './assets/images/malllogo.webp',
    './assets/images/MallCoverImage.webp',
    './assets/images/developerlogo.webp',
    './assets/images/DeveloperPageImage.webp',
    './assets/images/Developer-Icon-blue.webp',
    './assets/images/Mall-Location-Map.webp',
    './assets/images/developer-location-map.webp',
    './assets/images/Mall_images/1.webp',
    './assets/images/Mall_images/2.webp',
    './assets/images/Mall_images/3.webp',
    './assets/images/Mall_images/4.webp',
    './assets/images/Mall_images/5.webp',
    './assets/images/Mall_images/6.webp',
    './assets/images/Mall_images/7.webp',
    './assets/images/Mall_images/8.webp'
];

// Helper to broadcast progress messages to all client windows
async function broadcastProgress(progress, status) {
    try {
        // 1. Broadcast via modern BroadcastChannel (captures uncontrolled clients on first visit)
        const channel = new BroadcastChannel('pwa_precache_channel');
        channel.postMessage({
            type: 'SW_PRECACHE_PROGRESS',
            progress,
            status
        });
        channel.close();
    } catch(e) {
        console.warn('[SW] BroadcastChannel failed:', e);
    }

    try {
        // 2. Fallback: postMessage to uncontrolled clients
        const clients = await self.clients.matchAll({ includeUncontrolled: true });
        for (const client of clients) {
            client.postMessage({
                type: 'SW_PRECACHE_PROGRESS',
                progress,
                status
            });
        }
    } catch(e) {
        console.warn('[SW] Broadcast progress fallback failed:', e);
    }
}

// ── INSTALL: pre-cache all assets in parallel batches and broadcast progress ────────────────
self.addEventListener('install', event => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        console.log('[SW] Pre-caching all catalog assets in parallel...');
        
        let completed = 0;
        const total = PRECACHE_ASSETS.length;
        
        // Parallel batch worker pool (concurrency: 5 simultaneous downloads at a time)
        // This saturates connection bandwidth while preventing request starvation.
        const concurrencyLimit = 5;
        const queue = [...PRECACHE_ASSETS];
        
        async function worker() {
            while (queue.length > 0) {
                const url = queue.shift();
                if (!url) continue;
                
                try {
                    const fetchUrl = `${url}?_cb=${Date.now()}`;
                    const res = await fetch(fetchUrl, { cache: 'no-store' });
                    if (res.ok) {
                        await cache.put(url, res);
                    } else {
                        throw new Error(`HTTP Status ${res.status}`);
                    }
                } catch(e) {
                    console.warn('[SW] Precache skip:', url, e.message);
                } finally {
                    completed++;
                    const percentage = Math.round((completed / total) * 100);
                    await broadcastProgress(percentage, 'installing');
                }
            }
        }
        
        // Spawn parallel workers
        const workers = Array(concurrencyLimit).fill(null).map(() => worker());
        await Promise.all(workers);
        
        console.log('[SW] Parallel pre-caching completed.');
        await broadcastProgress(100, 'complete');
        self.skipWaiting();
    })());
});

// ── ACTIVATE: clean up old caches ────────────────
self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(keys =>
            Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
        ).then(() => self.clients.claim())
    );
});

// ── FETCH: handle all requests ─────────────────────────────────────────────
self.addEventListener('fetch', event => {
    const url = new URL(event.request.url);

    // Skip non-GET and chrome-extension requests
    if (event.request.method !== 'GET') return;
    if (!url.protocol.startsWith('http')) return;

    // Skip ping requests so they always hit the actual network
    if (url.searchParams.has('ping')) return;

    // Admin panel — never cache, always fresh (browser only)
    if (url.pathname.endsWith('/admin.html')) return;



    // DATA requests (data.json or API) — Network First + Cache Busting
    if (url.pathname === DATA_URL || url.pathname.startsWith(API_URL) || url.pathname.startsWith(API_FUNCTIONS_URL)) {
        event.respondWith(networkFirst(event.request, true)); // true = add cache buster
        return;
    }

    // HTML Pages — Cache First (they are heavy shell pages; dynamic data is loaded fresh via data.json)
    if (event.request.mode === 'navigate' || url.pathname.endsWith('.html')) {
        event.respondWith(cacheFirst(event.request));
        return;
    }

    // Everything else (Images, CSS, JS) — Cache First
    event.respondWith(cacheFirst(event.request));
});

// ── STRATEGIES ─────────────────────────────────────────────────────────────

/** Network First: try network, update cache, fall back to cache */
async function networkFirst(request, cacheBust = false) {
    const cache = await caches.open(CACHE_NAME);
    
    // Create a versioned request if needed to bypass browser/CDN cache
    let fetchRequest = request.clone();
    if (cacheBust) {
        const url = new URL(request.url);
        url.searchParams.set('_t', Date.now());
        fetchRequest = new Request(url, { cache: 'no-store' });
    }

    try {
        const networkRes = await fetch(fetchRequest);
        if (networkRes.ok) {
            // Save to cache without the timestamp in the key
            cache.put(request, networkRes.clone());
        }
        return networkRes;
    } catch {
        let cached = await cache.match(request);
        
        // Pathname fallback match (robust against relative/absolute subpath issues)
        if (!cached) {
            try {
                const url = new URL(request.url);
                const keys = await cache.keys();
                for (const key of keys) {
                    const cachedUrl = new URL(key.url);
                    if (cachedUrl.pathname === url.pathname) {
                        cached = await cache.match(key);
                        break;
                    }
                }
            } catch(e) {
                console.warn('[SW] Pathname fallback match in networkFirst failed:', e);
            }
        }

        if (cached) {
            // Create a new response with the same body but custom header indicating it's from SW cache
            const headers = new Headers(cached.headers);
            headers.set('X-From-SW-Cache', 'true');
            return new Response(cached.clone().body, {
                status: cached.status,
                statusText: cached.statusText,
                headers: headers
            });
        }
        return new Response('{"error":"offline"}', {
            status: 503,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}

/** Cache First: serve from cache, fetch from network if missing */
async function cacheFirst(request) {
    const cache  = await caches.open(CACHE_NAME);
    let cached = await cache.match(request);
    
    // Pathname fallback match (robust against relative/absolute subpath issues)
    if (!cached) {
        try {
            const url = new URL(request.url);
            const keys = await cache.keys();
            for (const key of keys) {
                const cachedUrl = new URL(key.url);
                if (cachedUrl.pathname === url.pathname) {
                    cached = await cache.match(key);
                    break;
                }
            }
        } catch(e) {
            console.warn('[SW] Pathname fallback match in cacheFirst failed:', e);
        }
    }
    
    if (cached) {
        return cached;
    }
    
    try {
        const networkRes = await fetch(request);
        if (networkRes.ok) cache.put(request, networkRes.clone());
        return networkRes;
    } catch {
        return new Response('Offline', { status: 503 });
    }
}

// ── BACKGROUND SYNC: notify clients when new data arrives ──────────────────
self.addEventListener('message', event => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
    if (event.data && event.data.type === 'CACHE_UPDATED') {
        // Broadcast to all clients that data changed
        self.clients.matchAll().then(clients => {
            clients.forEach(c => c.postMessage({ type: 'DATA_UPDATED' }));
        });
    }
});
