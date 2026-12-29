/**
 * TheMall iCatalog — Global Data Sync Layer v2
 * =============================================
 * Single source of truth. Used by admin, floor plans, and payment plans.
 *
 * DATA SOURCES (priority order):
 *  Online  → /api/data  (Netlify Function → Netlify Blob)
 *  Offline → localStorage cache (updated every time online data loads)
 *  First   → /data.json (static file, seed data, fallback if API fails first time)
 *
 * SAVE (admin only, online):
 *  POST /api/data with X-Admin-Key header
 *  Also updates localStorage cache
 *
 * STATUS:
 *  Fires 'thaMallDataEvent' custom event on window with { event, data, source }
 */

const ThaMallDB = (() => {
    const API_URL    = './api/data';
    const SEED_URL   = './data.json';
    const LOCAL_KEY  = 'tha_mall_admin_data';
    const TS_KEY     = 'tha_mall_data_ts';
    const SYNC_TS_KEY = 'tha_mall_last_sync';

    let _lastSource = 'cache';
    let _isOnline   = null;
    let _connChecked = false;
    let _syncInProgress = false;
    let _lastSyncTime   = 0;

    // Listen to browser events as hints, but verify actively to handle iOS Safari peculiarities
    window.addEventListener('online',  () => {
        ping().then(online => {
            _connChecked = true;
            _notify('networkStatus', { online, checked: true });
        });
    });
    window.addEventListener('offline', () => {
        _isOnline = false;
        _connChecked = true;
        _notify('networkStatus', { online: false, checked: true });
    });

    // ── INTERNAL HELPERS ────────────────────────────────────────────────────

    const MIRROR = 'thamall-data-v1', MIRROR_KEY = '/__thamall_last_data';
    function _cacheWrite(data) {
        try {
            localStorage.setItem(LOCAL_KEY, JSON.stringify(data));
            localStorage.setItem(TS_KEY, data._savedAt || new Date().toISOString());
            localStorage.setItem(SYNC_TS_KEY, new Date().toISOString());
        } catch(e) { /* storage full or private mode */ }
        // second copy in Cache Storage: if the browser clears localStorage we still have the last dashboard data
        try { if (window.caches) caches.open(MIRROR).then(c => c.put(MIRROR_KEY, new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json', 'X-Synced-At': new Date().toISOString() } }))).catch(() => {}); } catch(e) {}
    }
    let _mirrorTs = null;
    async function _mirrorRead() {
        try { if (!window.caches) return null; const c = await caches.open(MIRROR), r = await c.match(MIRROR_KEY); if (!r) return null; const d = await r.json(); _mirrorTs = r.headers.get('X-Synced-At'); return d; } catch(e) { return null; }
    }
    // ask the browser to keep our saved data (not to clear it when storage is low / the site is unused for a while)
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch(e) {}

    function _cacheRead() {
        try {
            const raw = localStorage.getItem(LOCAL_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch(e) { return null; }
    }

    function _getAdminPassword() {
        try {
            const p = JSON.parse(localStorage.getItem('admin_profile') || '{}');
            return p.password || 'admin';
        } catch { return 'admin'; }
    }

    function _notify(eventName, detail) {
        window.dispatchEvent(new CustomEvent('thaMallDataEvent', { detail: { event: eventName, ...detail } }));
    }

    // ── LOAD ────────────────────────────────────────────────────────────────
    /**
     * Load catalog data.
     * Instantly returns local cache (0ms delay) and silently syncs with Netlify Blobs in background.
     * Returns Promise<{ data: object, source: 'api'|'cache'|'seed'|'default' }>
     */
    async function load() {
        // Read local cache instantly
        let cached = _cacheRead();
        // First visit (no cache yet): wait for the real server data so pages never paint the bundled defaults (all-green bug)
        if (!cached) { cached = await _mirrorRead(); if (cached) { _cacheWrite(cached); if (_mirrorTs) { try { localStorage.setItem(SYNC_TS_KEY, _mirrorTs); } catch(e) {} } } }
        if (!cached) {
            await _backgroundSync(true);
            cached = _cacheRead();
        }
        // Never show the bundled defaults (all units "available"): without any saved dashboard data we say so instead of showing wrong statuses.
        if (!cached) _showNoData();
        const initialData = cached || { units: {}, plans: [], positions: [], prices: {}, categories: [], _noData: true };
        _lastSource = cached ? 'cache' : 'none';

        // Notify client pages asynchronously so that they render the local data immediately
        setTimeout(() => {
            _notify('loaded', { source: _lastSource, data: initialData });
        }, 0);

        // Silent background sync
        _backgroundSync();

        return { data: initialData, source: _lastSource };
    }

    /**
     * Silent, non-blocking background sync with the Netlify Blobs Cloud Storage
     */
    let _etag = '';
    async function _backgroundSync(force) {
        if (_syncInProgress) return;
        
        // Rate limit background sync to once every 10 seconds unless forced
        if (!force && Date.now() - _lastSyncTime < 10000) {
            return;
        }

        _syncInProgress = true;

        try {
            // One request per check (the old separate "ping" doubled the traffic): the data request itself tells us whether the server is reachable.
            let newData = null;
            let newSource = 'api';

            // Online: fetch latest data from API
            try {
                const res = await fetch(API_URL, { cache: 'no-store', headers: _etag ? { 'If-None-Match': _etag } : {} });
                if (res.status === 304) { // nothing changed since the last check
                    _isOnline = true; _connChecked = true; _lastSyncTime = Date.now();
                    try { localStorage.setItem(SYNC_TS_KEY, new Date().toISOString()); } catch(e) {}
                    _notify('networkStatus', { online: true, checked: true });
                    return;
                }
                if (!res.ok) throw new Error(`API ${res.status}`);
                if (res.headers.get('X-From-SW-Cache') === 'true') {
                    throw new Error('SW Cache');
                }
                newData = await res.json();
                _etag = res.headers.get('ETag') || '';
                _isOnline = true; _connChecked = true;
                _notify('networkStatus', { online: true, checked: true });
                newSource = 'api';
            } catch (e) {
                // Do NOT fall back to the old bundled data.json: it holds outdated demo statuses and would overwrite the last real dashboard data.
                console.log('[ThaMallDB] BG sync fetch failed:', e.message);
                _isOnline = false; _connChecked = true;
                _notify('networkStatus', { online: false, checked: true });
            }

            if (newData) {
                const cached = _cacheRead();
                const oldSavedAt = cached ? (cached._savedAt || '') : '';
                const newSavedAt = newData._savedAt || '';

                _lastSource = newSource;
                _lastSyncTime = Date.now();

                // If cloud data is newer, update locally and broadcast dynamic reload event
                if (newSavedAt !== oldSavedAt) {
                    _cacheWrite(newData);
                    console.log(`[ThaMallDB] Dynamic update received via background sync (${newSource})`);
                    _notify('loaded', { source: newSource, data: newData });
                    window.dispatchEvent(new CustomEvent('thaMallRemoteUpdate'));
                } else {
                    try { localStorage.setItem(SYNC_TS_KEY, new Date().toISOString()); } catch(e) {}
                    _notify('networkStatus', { online: true, checked: true });
                }
            }
        } catch (err) {
            console.error('[ThaMallDB] Background sync error:', err);
        } finally {
            _syncInProgress = false;
        }
    }

    // ── SAVE ────────────────────────────────────────────────────────────────
    /**
     * Save catalog data (admin only).
     * Always updates localStorage. Also POSTs to API when online.
     * Returns Promise<{ ok: boolean, source: 'api'|'local', error?: string }>
     */
    async function save(data) {
        data._savedAt = new Date().toISOString();
        data._version = (data._version || 0) + 1;

        // Always write to local cache
        _cacheWrite(data);

        const realOnline = await ping();
        if (!realOnline) {
            _lastSource = 'cache';
            _notify('saveError', { error: 'offline' });
            return { ok: false, source: 'local', error: 'offline' };
        }

        try {
            const res = await fetch(API_URL, {
                method:  'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Admin-Key':  _getAdminPassword()
                },
                body: JSON.stringify(data)
            });

            if (!res.ok) {
                const msg = await res.text();
                throw new Error(`HTTP ${res.status}: ${msg}`);
            }

            _lastSource = 'api';
            _notify('saved', { source: 'api', data });

            // Tell SW to broadcast to all open tabs
            if (navigator.serviceWorker && navigator.serviceWorker.controller) {
                navigator.serviceWorker.controller.postMessage({ type: 'CACHE_UPDATED' });
            }

            return { ok: true, source: 'api' };

        } catch(err) {
            console.error('[ThaMallDB] Cloud save failed:', err.message);
            _lastSource = 'cache';
            let userError = err.message;
            if (err.message === 'Load failed' || err.name === 'TypeError') {
                userError = 'فشل الاتصال بالخادم (تأكد من تشغيل netlify dev أو الاتصال بالإنترنت)';
            }
            _notify('saveError', { error: userError });
            return { ok: false, source: 'local', error: userError };
        }
    }

    // ── STATUS HELPERS ──────────────────────────────────────────────────────
    function isOnline()     { return _isOnline; }
    function getSyncStatus() { return { online: _isOnline, checked: _connChecked, source: _lastSource }; }
    function getCacheTime() { return localStorage.getItem(TS_KEY); }
    /** When this device last received data from the dashboard, as "day month year hh:mm" (Arabic), or '' if never. */
    function getLastSyncText() {
        const v = localStorage.getItem(SYNC_TS_KEY); if (!v) return '';
        const d = new Date(v); if (isNaN(d)) return '';
        const M = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'], p = n => String(n).padStart(2, '0');
        return `${d.getDate()} ${M[d.getMonth()]} ${d.getFullYear()} الساعة ${p(d.getHours())}:${p(d.getMinutes())}`;
    }
    function _showNoData() {
        const draw = () => {
            if (document.getElementById('thamall-nodata')) return;
            const o = document.createElement('div'); o.id = 'thamall-nodata';
            o.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#0d1b3d;color:#fff;display:flex;align-items:center;justify-content:center;text-align:center;padding:30px;font:600 18px/1.9 Alexandria,Tahoma,sans-serif;direction:rtl';
            o.innerHTML = '<div>لا توجد بيانات محفوظة على هذا الجهاز بعد.<br><span style="font-weight:400;font-size:15px;opacity:.85">افتح الكتالوج مرة واحدة وأنت متصل بالإنترنت ليحفظ آخر بيانات محدّثة، وبعدها يعمل دون اتصال.</span></div>';
            document.body.appendChild(o);
            const rm = () => { o.remove(); location.reload(); }; window.addEventListener('online', rm, { once: true });
        };
        document.body ? draw() : document.addEventListener('DOMContentLoaded', draw);
    }

    /**
     * Actively verify connection to the server
     */
    async function ping() {
        const controller = new AbortController();
        const id = setTimeout(() => controller.abort(), 2500); // 2.5s timeout

        try {
            // Fetch the API endpoint with a unique ping parameter using GET
            // The Service Worker will ignore this because of url.searchParams.has('ping')
            const res = await fetch(`${API_URL}?ping=${Date.now()}-${Math.random()}`, { 
                method: 'GET', 
                cache: 'no-store',
                signal: controller.signal
            });
            clearTimeout(id);
            // Any response code under 500 (e.g. 200, 304, 404 fallback) means the server is running and accessible
            const online = res.status < 500;
            _isOnline = online;
            _connChecked = true;
            return online;
        } catch {
            clearTimeout(id);
            _isOnline = false;
            _connChecked = true;
            return false;
        }
    }


    // ── PLAN PRICING (same rules as iSALES; plans come from the shared dashboard) ──
    const PER_YEAR = { quarterly: 4, semi: 2, yearly: 1 };
    const FREQ_AR  = { monthly: 'القسط الشهري', quarterly: 'القسط الربع سنوي', semi: 'القسط النصف سنوي', yearly: 'القسط السنوي', none: 'القسط' };
    function calcPlan(plan, ppm, area, data) {
        const total = Math.round((+ppm || 0) * (+area || 0));
        const m = data && data.maintenance;
        const maint = m && m.on ? { amt: m.type === 'amt' ? Math.round(m.amt || 0) : Math.round(total * (m.pct || 0) / 100), pct: m.type === 'pct' ? m.pct : null, due: m.due || '' } : null;
        if (plan.kind === 'cash') return { total, down: total, rest: 0, count: 0, inst: 0, freq: 'none', payments: [], payTotal: 0, maint, cash: true };
        const down = Math.round(total * (plan.down || 0) / 100);
        let pays = (plan.payments || []).map(x => {
            const count = x.mode === 'every' ? Math.max(1, plan.years * (PER_YEAR[x.every] || 1)) : 1;
            return { name: x.name || 'دفعة', due: x.due || '', count, each: x.type === 'amt' ? Math.round(x.amt || 0) : Math.round(total * (x.pct || 0) / 100) };
        });
        if (!pays.length && plan.yearly > 0) pays = [{ name: 'دفعة سنوية', due: '', count: plan.years, each: Math.round(total * plan.yearly / 100) }];
        const payTotal = pays.reduce((s, x) => s + x.each * x.count, 0), rest = Math.max(0, total - down - payTotal);
        const freq = plan.freq || 'monthly', fm = (data && data.frequencies) || { monthly: 12, quarterly: 4, semi: 2, yearly: 1 };
        const count = freq === 'none' ? 0 : plan.years * (fm[freq] || 12);
        return { total, down, rest, count, inst: count ? Math.round(rest / count) : 0, freq, payments: pays, payTotal, maint, cash: false };
    }
    function planLabel(plan) { return plan.kind === 'cash' ? 'كاش' : `${plan.years} سنوات - ${plan.down}% مقدم`; }

    // ── DEFAULT DATA ────────────────────────────────────────────────────────
    function _defaults() {
        return {
            plans: [
                { id: 'p1', name: 'الخطة الأولى',   years: 5, down: 10, yearly: 0 },
                { id: 'p2', name: 'الخطة الثانية',   years: 6, down: 15, yearly: 6 },
                { id: 'p3', name: 'الخطة الثالثة',   years: 7, down: 20, yearly: 8 }
            ],
            categories: ['مطعم', 'محل', 'مكتب', 'ملابس', 'ادوات منزلية', 'ادوات كهربائية', 'موبايلات'],
            positions:  ['ارضي / خارجي', 'ارضي / داخلي', 'اول علوي / خارجي', 'اول علوي / داخلي'],
            units:  {
                "G-01": { "code": "G-01", "area": 52, "position": "ارضي / خارجي",     "categories": ["محل"], "status": "متاح" },
                "G-02": { "code": "G-02", "area": 48, "position": "ارضي / خارجي",     "categories": ["محل"], "status": "متاح" },
                "G-03": { "code": "G-03", "area": 55, "position": "ارضي / خارجي",     "categories": ["محل"], "status": "متاح" },
                "G-04": { "code": "G-04", "area": 50, "position": "ارضي / خارجي",     "categories": ["محل"], "status": "متاح" },
                "G-05": { "code": "G-05", "area": 47, "position": "ارضي / خارجي",     "categories": ["محل"], "status": "متاح" },
                "G-06": { "code": "G-06", "area": 53, "position": "ارضي / خارجي",     "categories": ["مطعم"], "status": "متاح" },
                "G-07": { "code": "G-07", "area": 45, "position": "ارضي / داخلي",     "categories": ["محل"], "status": "متاح" },
                "G-08": { "code": "G-08", "area": 49, "position": "ارضي / داخلي",     "categories": ["محل"], "status": "متاح" },
                "G-09": { "code": "G-09", "area": 51, "position": "ارضي / داخلي",     "categories": ["ملابس"], "status": "متاح" },
                "G-10": { "code": "G-10", "area": 46, "position": "ارضي / داخلي",     "categories": ["محل"], "status": "متاح" },
                "G-11": { "code": "G-11", "area": 54, "position": "ارضي / داخلي",     "categories": ["ادوات كهربائية"], "status": "متاح" },
                "G-12": { "code": "G-12", "area": 50, "position": "ارضي / داخلي",     "categories": ["موبايلات"], "status": "متاح" },
                "F-01": { "code": "F-01", "area": 35, "position": "اول علوي / خارجي", "categories": ["مكتب"], "status": "متاح" },
                "F-02": { "code": "F-02", "area": 38, "position": "اول علوي / خارجي", "categories": ["مكتب"], "status": "متاح" },
                "F-03": { "code": "F-03", "area": 32, "position": "اول علوي / خارجي", "categories": ["مكتب"], "status": "متاح" },
                "F-04": { "code": "F-04", "area": 40, "position": "اول علوي / خارجي", "categories": ["مكتب"], "status": "متاح" },
                "F-05": { "code": "F-05", "area": 36, "position": "اول علوي / خارجي", "categories": ["محل"], "status": "متاح" },
                "F-06": { "code": "F-06", "area": 33, "position": "اول علوي / خارجي", "categories": ["ملابس"], "status": "متاح" },
                "F-07": { "code": "F-07", "area": 37, "position": "اول علوي / خارجي", "categories": ["محل"], "status": "متاح" },
                "F-08": { "code": "F-08", "area": 34, "position": "اول علوي / داخلي", "categories": ["مكتب"], "status": "متاح" },
                "F-09": { "code": "F-09", "area": 39, "position": "اول علوي / داخلي", "categories": ["مكتب"], "status": "متاح" },
                "F-10": { "code": "F-10", "area": 31, "position": "اول علوي / داخلي", "categories": ["محل"], "status": "متاح" },
                "F-11": { "code": "F-11", "area": 36, "position": "اول علوي / داخلي", "categories": ["ادوات منزلية"], "status": "متاح" },
                "F-12": { "code": "F-12", "area": 42, "position": "اول علوي / داخلي", "categories": ["مكتب"], "status": "متاح" },
                "F-13": { "code": "F-13", "area": 35, "position": "اول علوي / داخلي", "categories": ["مكتب"], "status": "متاح" },
                "F-14": { "code": "F-14", "area": 38, "position": "اول علوي / داخلي", "categories": ["محل"], "status": "متاح" }
            },
            prices: {
                'ارضي / خارجي':     { p1: 115000, p2: 120000, p3: 125000 },
                'ارضي / داخلي':     { p1: 115000, p2: 120000, p3: 125000 },
                'اول علوي / خارجي': { p1: 115000, p2: 120000, p3: 125000 },
                'اول علوي / داخلي': { p1: 115000, p2: 120000, p3: 125000 }
            },
            _savedAt: null, _version: 1
        };
    }

    // ── LIVE UPDATES: poll the server every 60 s (+ on focus / tab visible / back online) so dashboard changes show without refresh
    // every 60 s (was 5 s): one conditional request that the server answers with "not modified" while nothing changed
    function _liveTick() { if (!document.hidden) _backgroundSync(); }
    setInterval(_liveTick, 60000);
    document.addEventListener('visibilitychange', _liveTick);
    window.addEventListener('focus', _liveTick);
    window.addEventListener('online', _liveTick);
    window.addEventListener('pageshow', _liveTick);

    // ── REGISTER SERVICE WORKER ─────────────────────────────────────────────
    function registerSW() {
        if (!('serviceWorker' in navigator)) return;

        navigator.serviceWorker.register('sw.js')
            .then(reg => {
                console.log('[SW] Registered:', reg.scope);

                // Check for updates every 10 minutes
                setInterval(() => { reg.update(); }, 1000 * 60 * 10);

                reg.onupdatefound = () => {
                    const installingWorker = reg.installing;
                    installingWorker.onstatechange = () => {
                        if (installingWorker.state === 'installed') {
                            if (navigator.serviceWorker.controller) {
                                // New update available! 
                                // We use skipWaiting() in sw.js, so it will activate soon.
                                console.log('[SW] New version installed. Activating...');
                            }
                        }
                    };
                };
            })
            .catch(err => console.warn('[SW] Registration failed:', err));

        // A new Service Worker taking control no longer reloads at once: updater.js refreshes at a safe moment (screen change / return to the app / idle).

        // Listen for data updates from SW (another tab saved)
        navigator.serviceWorker.addEventListener('message', e => {
            if (e.data && e.data.type === 'DATA_UPDATED') {
                window.dispatchEvent(new CustomEvent('thaMallRemoteUpdate'));
            }
        });
    }

    // Auto-register SW when this script loads (non-admin pages)
    if (document.currentScript) {
        // Defer until DOM is ready
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', registerSW);
        } else {
            registerSW();
        }
    }

    return { 
        load, save, isOnline, getSyncStatus, getCacheTime, getLastSyncText, ping, calcPlan, planLabel, FREQ_AR,
        LOCAL_KEY, on: (ev, cb) => {
            if (window._listeners && window._listeners[ev]) window._listeners[ev].push(cb);
        } 
    };
})();

window.ThaMallDB = ThaMallDB;
