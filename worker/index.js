// TheMall — one Cloudflare Worker for both tools.
//   /icatalog/*  and  /isales/*  : static files (built into dist/ by scripts/build.mjs)
//   /api/*                       : shared data (D1 database) used by iCATALOG and iSALES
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
      if (typeof password !== 'string' || password.length < 6) return 'pwShort';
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
  inc.users = inc.users.map(({ password, oldPassword, ...u }) => { if (typeof password === 'string' && password.length >= 6) pwSets.push([u.id, password]); return u; });
  inc.resets = {}; inc.pendingEmail = {};
  const next = await putKV(env, 'isales', inc, rev);
  if (next == null) return null;
  for (const [uid, pw] of pwSets) await setPw(env, uid, pw);
  const keep = new Set(inc.users.map(u => u.id));
  for (const u of cur?.users || []) if (!keep.has(u.id)) await env.DB.prepare('DELETE FROM creds WHERE uid = ?').bind(u.id).run();
  return next;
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
  return json({ err: 'notFound' }, 404);
}

/* ---------- iCATALOG API (same contract as the old Netlify function) ---------- */
async function icatalogGet(req, env) {
  let base = (await getKV(env, 'icatalog'))?.doc;
  if (!base) { const r = await env.ASSETS.fetch(new URL('/icatalog/data.json', req.url)); if (!r.ok) return json({ error: 'No data found' }, 404); base = await r.json(); }
  const sales = await getKV(env, 'isales');
  if (sales) { // the shared dashboard (iSALES) is the source of truth for status and area
    base = { ...base, units: { ...base.units } };
    for (const [code, u] of Object.entries(base.units)) {
      const s = sales.doc.units[code]; if (!s) continue;
      base.units[code] = { ...u, status: STATUS_AR[s.status] || u.status, area: s.area ?? u.area };
    }
    base._savedAt = `${base._savedAt || ''}|s${sales.rev}`;
  }
  return json(base);
}
async function icatalogPost(req, env) {
  if (!env.ADMIN_PASSWORD || req.headers.get('X-Admin-Key') !== env.ADMIN_PASSWORD) return json({ error: 'Unauthorized' }, 401);
  const body = await req.json(); body._savedAt = new Date().toISOString();
  const cur = await getKV(env, 'icatalog');
  if (await putKV(env, 'icatalog', body, cur ? cur.rev : 0) == null) return json({ error: 'Conflict, try again' }, 409);
  for (let i = 0; i < 3; i++) { // push status/area edits made in the iCATALOG admin into the shared dashboard
    const s = await getKV(env, 'isales'); if (!s) break;
    let changed = false;
    for (const [code, u] of Object.entries(body.units || {})) {
      const t = s.doc.units[code]; if (!t) continue;
      const st = STATUS_EN[u.status];
      if ((st && st !== t.status) || (u.area > 0 && u.area !== t.area)) { if (st) t.status = st; if (u.area > 0) t.area = u.area; t.rev = (t.rev || 0) + 1; t.updatedAt = Date.now(); changed = true; }
    }
    if (!changed || await putKV(env, 'isales', s.doc, s.rev) != null) break;
  }
  return json({ ok: true, savedAt: body._savedAt });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/') && !url.pathname.startsWith('/icatalog/api/')) return env.ASSETS.fetch(req);
    try {
      await init(env);
      const p = url.pathname;
      if (p === '/api/icatalog/data' || p === '/icatalog/api/data') return req.method === 'POST' ? icatalogPost(req, env) : icatalogGet(req, env);
      if (p.startsWith('/api/isales/')) return await isalesApi(req, env, p.slice('/api/isales/'.length));
      return json({ error: 'notFound' }, 404);
    } catch (e) { console.error(e); return json({ error: 'server' }, 500); }
  },
};
