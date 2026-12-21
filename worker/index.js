// TheMall — the same Worker code runs two Cloudflare projects (wrangler.icatalog.jsonc, wrangler.isales.jsonc)
// that share ONE D1 database: iCATALOG serves its site + GET /api/data, iSALES serves its site + /api/isales/*.
// Secrets to set in Cloudflare: ADMIN_PASSWORD (required).

const enc = new TextEncoder();
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...h } });
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const STATUS_AR = { available: 'متاح', reserved: 'محجوز', sold: 'مباع' };
const STATUS_EN = Object.fromEntries(Object.entries(STATUS_AR).map(([k, v]) => [v, k]));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const TOKEN_DAYS = 30;

let ready = null;
function init(env) {
  return ready || (ready = env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL, rev INTEGER NOT NULL DEFAULT 0)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS creds (uid TEXT PRIMARY KEY, hash TEXT NOT NULL, salt TEXT NOT NULL)'),
    // client links: one small row per send, deleted after 60 days (data = what the employee chose; opens = how many times the client opened it)
    env.DB.prepare('CREATE TABLE IF NOT EXISTS shares (id TEXT PRIMARY KEY, created INTEGER NOT NULL, expires INTEGER NOT NULL, uid TEXT NOT NULL, n INTEGER NOT NULL, codes TEXT NOT NULL, ch TEXT, opens INTEGER NOT NULL DEFAULT 0, first_open INTEGER, last_open INTEGER, data TEXT NOT NULL)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS shares_exp ON shares (expires)'),
  ]));
}
async function getKV(env, k) {
  const r = await env.DB.prepare('SELECT v, rev FROM kv WHERE k = ?').bind(k).first();
  return r ? { doc: JSON.parse(r.v), rev: r.rev } : null;
}
/** Compare-and-set: succeeds only if nobody saved since `rev`. */
async function putKV(env, k, doc, rev) {
  if (rev === 0) {
    const r = await env.DB.prepare('INSERT OR IGNORE INTO kv (k, v, rev) VALUES (?, ?, 1)').bind(k, JSON.stringify(doc)).run();
    return r.meta.changes === 1 ? 1 : null;
  }
  const r = await env.DB.prepare('UPDATE kv SET v = ?, rev = rev + 1 WHERE k = ? AND rev = ?').bind(JSON.stringify(doc), k, rev).run();
  return r.meta.changes === 1 ? rev + 1 : null;
}

/* ---------- passwords & tokens ---------- */
async function hashPw(pw, saltB64) {
  const salt = saltB64 ? unb64u(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, key, 256);
  return { hash: b64u(bits), salt: b64u(salt) };
}
async function checkPw(env, uid, pw) {
  const c = await env.DB.prepare('SELECT hash, salt FROM creds WHERE uid = ?').bind(uid).first();
  if (!c || typeof pw !== 'string') return false;
  const h = await hashPw(pw, c.salt);
  let d = 0; for (let i = 0; i < h.hash.length; i++) d |= h.hash.charCodeAt(i) ^ c.hash.charCodeAt(i);
  return d === 0 && h.hash.length === c.hash.length;
}
const setPw = async (env, uid, pw) => { const h = await hashPw(pw); await env.DB.prepare('INSERT OR REPLACE INTO creds (uid, hash, salt) VALUES (?, ?, ?)').bind(uid, h.hash, h.salt).run(); };
async function hmac(env, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode('tok:' + (env.SESSION_SECRET || env.ADMIN_PASSWORD || 'unset')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}
async function makeToken(env, uid) { const p = b64u(enc.encode(JSON.stringify({ u: uid, exp: Date.now() + TOKEN_DAYS * 864e5 }))); return p + '.' + await hmac(env, p); }
async function readToken(env, req) {
  const m = /^Bearer (.+)\.(.+)$/.exec(req.headers.get('Authorization') || ''); if (!m) return null;
  if (await hmac(env, m[1]) !== m[2]) return null;
  try { const p = JSON.parse(new TextDecoder().decode(unb64u(m[1]))); return p.exp > Date.now() ? p.u : null; } catch { return null; }
}

/* ---------- what clients may see ---------- */
function publicDoc(doc, rev) {
  const d = { ...doc, rev, resets: {}, pendingEmail: {} };
  d.users = doc.users.map(({ password, oldPassword, ...u }) => u);
  return d;
}

/* ---------- permission check for a save ---------- */
async function authorize(env, actor, cur, inc) {
  const isAdmin = actor.role === 'admin';
  if (!Array.isArray(inc.users) || !inc.units || !inc.project) return 'badDoc';
  if (isAdmin) {
    if (!inc.users.some(u => u.role === 'admin' && u.active)) return 'lastAdmin';
    return null;
  }
  if (!same(inc.project, cur.project)) return 'denied';
  const byId = new Map(cur.users.map(u => [u.id, u]));
  if (inc.users.length !== cur.users.length) return 'denied';
  for (const u of inc.users) {
    const old = byId.get(u.id); if (!old) return 'denied';
    const { password, oldPassword, ...rest } = u;
    if (u.id !== actor.id) { if (password != null || !same(rest, old)) return 'denied'; continue; }
    for (const k of ['id', 'role', 'active', 'perms', 'createdAt']) if (!same(rest[k], old[k])) return 'denied';
    if (rest.email !== old.email && old.email) return 'denied';
    if (password != null) {
      if (typeof password !== 'string' || password.length < 4) return 'pwShort';
      if (!old.mustChange && !(await checkPw(env, actor.id, oldPassword))) return 'oldWrong';
    }
  }
  const P = actor.perms || {};
  for (const [code, u] of Object.entries(inc.units)) {
    const o = cur.units[code]; if (!o) return 'denied';
    if (same(u, o)) continue;
    for (const k of new Set([...Object.keys(u), ...Object.keys(o)])) {
      if (same(u[k], o[k])) continue;
      if (k === 'status') { if (!(P.statuses || []).includes(u.status)) return 'denied'; }
      else if (k === 'area' || k === 'dims') { if (!P.editArea) return 'denied'; }
      else if (!['rev', 'updatedBy', 'updatedAt'].includes(k)) return 'denied';
    }
  }
  if (Object.keys(inc.units).length !== Object.keys(cur.units).length) return 'denied';
  const co = new Map(cur.conflicts.map(c => [c.id, c]));
  for (const c of inc.conflicts) { const o = co.get(c.id); if (o && !same(o, c) && !(actor.role === 'manager' && o.byRole === 'rep')) return 'denied'; }
  return null;
}

/** Store a validated doc: move plain passwords into the hashed table, keep them out of the document. */
async function persist(env, actor, cur, inc, rev) {
  const pwSets = [];
  inc.users = inc.users.map(({ password, oldPassword, ...u }) => { if (typeof password === 'string' && password.length >= 4) pwSets.push([u.id, password]); return u; });
  inc.resets = {}; inc.pendingEmail = {};
  const next = await putKV(env, 'isales', inc, rev);
  if (next == null) return null;
  for (const [uid, pw] of pwSets) await setPw(env, uid, pw);
  const keep = new Set(inc.users.map(u => u.id));
  for (const u of cur?.users || []) if (!keep.has(u.id)) await env.DB.prepare('DELETE FROM creds WHERE uid = ?').bind(u.id).run();
  return next;
}

/* ---------- client links (public page /s/<id>) ---------- */
const SHARE_DAYS = 60, ID_CHARS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), b => ID_CHARS[b % ID_CHARS.length]).join('');
const esc = x => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let docCache = { rev: -1, doc: null };
/** The live doc, re-parsed only when its revision changed (client pages poll it). */
async function liveDoc(env) {
  const r = await env.DB.prepare('SELECT rev FROM kv WHERE k = ?').bind('isales').first(); if (!r) return null;
  if (docCache.rev !== r.rev) { const c = await getKV(env, 'isales'); if (!c) return null; docCache = { rev: c.rev, doc: c.doc }; }
  return docCache;
}
async function shareGet(req, env, id) {
  const q = new URL(req.url).searchParams, since = +q.get('rev') || 0;
  const row = await env.DB.prepare('SELECT data, expires, last_open FROM shares WHERE id = ?').bind(id).first();
  if (!row) return json({ err: 'gone' }, 404);
  if (row.expires < Date.now()) return json({ err: 'gone' }, 410);
  const now = Date.now();
  // only the first load of a page counts as an "open" (not the 30 s refreshes, not link previews); repeats within a minute are ignored
  if (q.get('o') === '1' && !(row.last_open && now - row.last_open < 60000)) await env.DB.prepare('UPDATE shares SET opens = opens + 1, first_open = COALESCE(first_open, ?1), last_open = ?1 WHERE id = ?2').bind(now, id).run();
  const live = await liveDoc(env); if (!live) return json({ err: 'gone' }, 404);
  if (since === live.rev && q.get('o') !== '1') return json({ unchanged: true, rev: live.rev });
  const share = JSON.parse(row.data), P = live.doc.project, codes = share.items.map(i => i.code);
  const units = {}, pre = new Set();
  for (const c of codes) { const u = live.doc.units[c]; if (u) { units[c] = { floor: u.floor, loc: u.loc, area: u.area, dims: u.dims, status: u.status, acts: u.acts }; pre.add(u.floor + '|' + u.loc + '|'); } }
  const ppm = {}; for (const [k, v] of Object.entries(P.ppm || {})) if ([...pre].some(x => k.startsWith(x))) ppm[k] = v;
  const project = { name: P.name, currency: P.currency, plans: P.plans, defaultPlanId: P.defaultPlanId, frequencies: P.frequencies, maintenance: P.maintenance, customPlan: P.customPlan, locations: P.locations, plan: P.plan, ppm };
  return json({ share, now: { project, units }, rev: live.rev });
}
async function shareCreate(req, env, actor, cur) {
  const b = await req.json().catch(() => null);
  if (!b || !Array.isArray(b.items) || !b.items.length || b.items.length > 40) return json({ err: 'badShare' }, 400);
  const items = []; const codes = [];
  for (const it of b.items) {
    const u = cur.doc.units[it?.code]; if (!u) return json({ err: 'badUnit' }, 400);
    items.push({ code: it.code, disc: Math.max(0, Math.min(100, +it.disc || 0)), picks: Array.isArray(it.picks) ? it.picks.slice(0, 12) : [] }); codes.push(it.code);
  }
  const at = Date.now(), data = JSON.stringify({ v: 1, lang: b.lang === 'en' ? 'en' : 'ar', name: cur.doc.project.name, rep: actor.name, at, items, snap: b.snap || {}, snapPlans: b.snapPlans || {} });
  if (data.length > 64000) return json({ err: 'tooBig' }, 413);
  await env.DB.prepare('DELETE FROM shares WHERE expires < ?').bind(at).run();
  const id = newId(), exp = at + SHARE_DAYS * 864e5;
  await env.DB.prepare('INSERT INTO shares (id, created, expires, uid, n, codes, ch, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(id, at, exp, actor.id, items.length, codes.join(','), null, data).run();
  return json({ ok: true, id, url: new URL('/s/' + id, req.url).href, expires: exp });
}
/** HTML of /s/<id>: the static page with the WhatsApp preview tags (og:*) filled in. */
async function sharePage(req, env, id) {
  const url = new URL(req.url);
  const r = await env.ASSETS.fetch(new Request(new URL('/share.html', url), req)); if (!r.ok) return r;
  let name = 'iSALES', lang = 'ar';
  try { const row = await env.DB.prepare('SELECT data, expires FROM shares WHERE id = ?').bind(id).first(); if (row && row.expires > Date.now()) { const d = JSON.parse(row.data); name = d.name || name; lang = d.lang === 'en' ? 'en' : 'ar'; } } catch (e) {}
  const title = lang === 'en' ? `Available units comparison — ${name}` : `مقارنة الوحدات المتاحة لمشروع ${name}`, desc = lang === 'en' ? 'Your selected units and payment plans' : 'الوحدات اللي اخترتها وخطط السداد المناسبة';
  const og = `<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${esc(url.origin)}/assets/og-share.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:url" content="${esc(url.href)}"><meta name="twitter:card" content="summary_large_image"><title>${esc(title)}</title>`;
  const html = (await r.text()).replace(/<!--og-->[\s\S]*?<!--\/og-->/, og);
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}
/** Link statistics for the dashboard: an employee sees his own links, managers and the admin see everyone's. */
async function shareList(env, actor) {
  const own = actor.role === 'rep';
  const q = env.DB.prepare(`SELECT id, created, expires, uid, n, codes, ch, opens, first_open, last_open FROM shares ${own ? 'WHERE uid = ?' : ''} ORDER BY created DESC LIMIT 1000`);
  const { results } = await (own ? q.bind(actor.id) : q).all();
  return json({ shares: results.map(r => ({ ...r, codes: r.codes.split(',') })) });
}

/* ---------- iSALES API ---------- */
async function isalesApi(req, env, path) {
  if (path === 'status' && req.method === 'GET') return json({ seeded: !!(await getKV(env, 'isales')) });

  if (path === 'seed' && req.method === 'POST') {
    if (!env.ADMIN_PASSWORD || req.headers.get('X-Admin-Key') !== env.ADMIN_PASSWORD) return json({ err: 'unauthorized' }, 401);
    if (await getKV(env, 'isales')) return json({ err: 'alreadySeeded' }, 409);
    const { doc } = await req.json();
    if (!doc || !Array.isArray(doc.users) || !doc.users.some(u => u.role === 'admin' && u.password)) return json({ err: 'badDoc' }, 400);
    const n = await persist(env, null, null, doc, 0);
    return n ? json({ ok: true }) : json({ err: 'alreadySeeded' }, 409);
  }

  { const m = /^s\/([A-Za-z0-9_-]{6,32})$/.exec(path); if (m && req.method === 'GET') return shareGet(req, env, m[1]); }

  if (path === 'login' && req.method === 'POST') {
    const { id, password } = await req.json();
    const cur = await getKV(env, 'isales'); if (!cur) return json({ err: 'notSeeded' }, 503);
    const k = String(id || '').trim().toLowerCase();
    const u = cur.doc.users.find(x => x.username === k || (x.email && x.email.toLowerCase() === k));
    if (!u || !(await checkPw(env, u.id, password))) return json({ err: 'badLogin' }, 401);
    if (!u.active) return json({ err: 'disabled' }, 403);
    return json({ token: await makeToken(env, u.id), userId: u.id, rev: cur.rev, doc: publicDoc(cur.doc, cur.rev) });
  }

  const uid = await readToken(env, req); if (!uid) return json({ err: 'auth' }, 401);
  const cur = await getKV(env, 'isales'); if (!cur) return json({ err: 'notSeeded' }, 503);
  const actor = cur.doc.users.find(u => u.id === uid);
  if (!actor || !actor.active) return json({ err: 'auth' }, 401);

  if (path === 'doc' && req.method === 'GET') {
    const since = +new URL(req.url).searchParams.get('rev') || 0;
    return since === cur.rev ? json({ unchanged: true, rev: cur.rev }) : json({ rev: cur.rev, doc: publicDoc(cur.doc, cur.rev) });
  }
  if (path === 'doc' && req.method === 'PUT') {
    const { baseRev, doc } = await req.json();
    if (baseRev !== cur.rev) return json({ err: 'stale', rev: cur.rev, doc: publicDoc(cur.doc, cur.rev) }, 409);
    const bad = await authorize(env, actor, cur.doc, doc); if (bad) return json({ err: bad }, 403);
    const next = await persist(env, actor, cur.doc, doc, cur.rev);
    if (next == null) { const c2 = await getKV(env, 'isales'); return json({ err: 'stale', rev: c2.rev, doc: publicDoc(c2.doc, c2.rev) }, 409); }
    const now = await getKV(env, 'isales');
    return json({ ok: true, rev: next, doc: publicDoc(now.doc, next) });
  }
  if (path === 'share' && req.method === 'POST') return shareCreate(req, env, actor, cur);
  if (path === 'shares' && req.method === 'GET') return shareList(env, actor);
  { const m = /^share\/([A-Za-z0-9_-]{6,32})\/ch$/.exec(path);
    if (m && req.method === 'POST') { const { ch } = await req.json().catch(() => ({})); if (!['wa', 'mail', 'other', 'copy'].includes(ch)) return json({ err: 'bad' }, 400);
      await env.DB.prepare('UPDATE shares SET ch = ? WHERE id = ? AND uid = ?').bind(ch, m[1], actor.id).run(); return json({ ok: true }); } }
  return json({ err: 'notFound' }, 404);
}


/* The shared dashboard (iSALES) is the single source of truth: iCATALOG data is derived from it. */
const FLOOR_AR = { G: 'ارضي', '1': 'اول علوي', '2': 'ثاني علوي', '3': 'ثالث علوي' };
const LOC_AR = { front: 'خارجي', back: 'داخلي' };
const ACT_AR = { shop: 'محل', restaurant: 'مطعم', office: 'مكتب', clothes: 'ملابس', homeware: 'ادوات منزلية', electronics: 'ادوات كهربائية', mobiles: 'موبايلات' };
function fromDashboard(base, sales) {
  const P = sales.doc.project, locs = P.locations || [];
  const posOf = u => { const l = locs.find(x => x.id === u.loc); return `${FLOOR_AR[u.floor] || u.floor} / ${LOC_AR[u.loc] || (l && l.ar) || u.loc}`; };
  // ALL plans (cash + installments) with everything the catalog needs to price them exactly like iSALES.
  const plans = P.plans.map(p => ({
    id: p.id, kind: p.kind === 'cash' ? 'cash' : 'installment',
    name: p.kind === 'cash' ? 'كاش' : ((p.name && (p.name.ar || (typeof p.name === 'string' && p.name))) || `خطة ${p.years} سنوات`),
    years: p.years || 0, down: p.kind === 'cash' ? 100 : (p.down || 0), freq: p.freq || 'monthly', payments: p.payments || [],
  }));
  const positions = [], prices = {}, units = {}, cats = new Set(base.categories || []);
  for (const [code, u] of Object.entries(sales.doc.units)) {
    const position = posOf(u), old = (base.units || {})[code] || {};
    if (!positions.includes(position)) positions.push(position);
    const categories = (u.acts || []).map(a => ACT_AR[a] || a); categories.forEach(c => cats.add(c));
    units[code] = { ...old, code, area: u.area, position, status: STATUS_AR[u.status] || old.status, categories: categories.length ? categories : (old.categories || []) };
    prices[position] ||= {};
    for (const p of plans) { const v = +P.ppm?.[`${u.floor}|${u.loc}|${p.id}`]; if (v > 0) prices[position][p.id] = v; }
  }
  return { ...base, units, plans, positions, prices, maintenance: P.maintenance || { on: false }, frequencies: P.frequencies || { monthly: 12, quarterly: 4, semi: 2, yearly: 1 }, defaultPlanId: P.defaultPlanId || null, fromDashboard: true, categories: [...cats], _savedAt: `${base._savedAt || ''}|s${sales.rev}` };
}

/* ---------- iCATALOG API (same contract as the old Netlify function) ---------- */
async function icatalogGet(req, env) {
  let base = (await getKV(env, 'icatalog'))?.doc;
  if (!base) { const r = await env.ASSETS.fetch(new URL('/data.json', req.url)); if (!r.ok) return json({ error: 'No data found' }, 404); base = await r.json(); }
  const sales = await getKV(env, 'isales');
  if (sales) base = fromDashboard(base, sales);
  return json(base);
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/') return env.ASSETS.fetch(new Request(new URL('/index.html', url), req)); // html_handling is off so .html pages keep their names (the catalog's page navigation relies on them)
    const sm = /^\/s\/([A-Za-z0-9_-]{6,32})$/.exec(url.pathname);
    if (sm && req.method === 'GET') { try { await init(env); } catch (e) {} return sharePage(req, env, sm[1]); }
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try {
      await init(env);
      const p = url.pathname;
      if (p === '/api/data') return req.method === 'GET' ? icatalogGet(req, env) : json({ error: 'Edit data from the iSALES dashboard' }, 405);
      if (p.startsWith('/api/isales/')) return await isalesApi(req, env, p.slice('/api/isales/'.length));
      return json({ error: 'notFound' }, 404);
    } catch (e) { console.error(e); return json({ error: 'server' }, 500); }
  },
};
