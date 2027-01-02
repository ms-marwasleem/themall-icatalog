// TheMall — the same Worker code runs two Cloudflare projects (wrangler.icatalog.jsonc, wrangler.isales.jsonc)
// that share ONE D1 database: iCATALOG serves its site + GET /api/data, iSALES serves its site + /api/isales/*.
// Secrets to set in Cloudflare: ADMIN_PASSWORD (required).

import { effPerms } from './perms.js';
import { usersErr, titlesErr } from './hierarchy.js';
import { pushApi, pushCron, notifyUids, cairoHour, PUSH_HOURS } from './push.js';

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
    // installed-app notifications: one row per device (Web Push subscription) and one per overdue item already announced
    env.DB.prepare('CREATE TABLE IF NOT EXISTS push_subs (id TEXT PRIMARY KEY, uid TEXT NOT NULL, ws TEXT NOT NULL DEFAULT \'r\', endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL, auth TEXT NOT NULL, ua TEXT NOT NULL DEFAULT \'\', created INTEGER NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS push_sent (uid TEXT NOT NULL, k TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (uid, k))'),
    // client links: one small row per send, kept forever for statistics (data = the page content, wiped after 60 days when the link expires; opens = how many times the client opened it)
    env.DB.prepare('CREATE TABLE IF NOT EXISTS shares (id TEXT PRIMARY KEY, created INTEGER NOT NULL, expires INTEGER NOT NULL, uid TEXT NOT NULL, n INTEGER NOT NULL, codes TEXT NOT NULL, ch TEXT, opens INTEGER NOT NULL DEFAULT 0, first_open INTEGER, last_open INTEGER, data TEXT NOT NULL)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS shares_exp ON shares (expires)'),
    // clients (follow-up): one row per client; the quotes sent to him are the rows of `shares` that point to it (client_id)
    env.DB.prepare('CREATE TABLE IF NOT EXISTS clients (id TEXT PRIMARY KEY, uid TEXT NOT NULL, name TEXT NOT NULL DEFAULT \'\', phone TEXT NOT NULL DEFAULT \'\', pkey TEXT NOT NULL DEFAULT \'\', email TEXT NOT NULL DEFAULT \'\', meeting TEXT NOT NULL DEFAULT \'\', source TEXT NOT NULL DEFAULT \'\', status TEXT NOT NULL DEFAULT \'new\', follow INTEGER, notes TEXT NOT NULL DEFAULT \'\', calls INTEGER NOT NULL DEFAULT 0, unit TEXT NOT NULL DEFAULT \'\', events TEXT NOT NULL DEFAULT \'[]\', created INTEGER NOT NULL, updated INTEGER NOT NULL, sold_at INTEGER, seen INTEGER NOT NULL DEFAULT 1)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS clients_pkey ON clients (pkey)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS clients_uid ON clients (uid)'),
    // usage statistics for the super admin ("متابعة المشروع"): one small row per event (visit, install, login...), pruned after 400 days
    env.DB.prepare('CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, tool TEXT NOT NULL, kind TEXT NOT NULL, ws TEXT NOT NULL DEFAULT \'r\', vid TEXT, src TEXT, country TEXT, city TEXT, dev TEXT, uid TEXT, lang TEXT)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS events_ts ON events (ts)'),
    // project images (gallery photos + area map): one row per image (base64 text), served at /img/<id> and cached for a year; the document only holds that URL
    // requests from the catalog's "request a viewing / call" form: status new -> done (the first employee to take it wins)
    env.DB.prepare('CREATE TABLE IF NOT EXISTS inquiries (id TEXT PRIMARY KEY, ws TEXT NOT NULL DEFAULT \'r\', created INTEGER NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL DEFAULT \'\', msg TEXT NOT NULL DEFAULT \'\', unit TEXT NOT NULL DEFAULT \'\', status TEXT NOT NULL DEFAULT \'new\', taken_by TEXT, taken_at INTEGER, client_id TEXT, ipk TEXT NOT NULL DEFAULT \'\')'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS inq_ws_created ON inquiries (ws, created)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS inq_rot (ws TEXT PRIMARY KEY, ptr INTEGER NOT NULL DEFAULT 0)'), // round-robin pointer of the automatic distribution (bumped atomically)
    env.DB.prepare('CREATE TABLE IF NOT EXISTS images (id TEXT PRIMARY KEY, ws TEXT NOT NULL DEFAULT \'r\', kind TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, b64 TEXT NOT NULL, created INTEGER NOT NULL)'),
  ]).then(async r => {
    // older databases: add the client columns to `shares` (safe to run again: an existing column just raises and is ignored)
    for (const c of ['client_id TEXT', 'cname TEXT', 'cphone TEXT', 'ws TEXT NOT NULL DEFAULT \'r\'']) { try { await env.DB.prepare('ALTER TABLE shares ADD COLUMN ' + c).run(); } catch (e) {} }
    try { await env.DB.prepare("ALTER TABLE clients ADD COLUMN origin TEXT NOT NULL DEFAULT 'isales'").run(); } catch (e) {} // where the client came from: 'isales' (an employee entered him) or 'catalog' (he asked through iCATALOG)
    try { await env.DB.prepare('ALTER TABLE clients ADD COLUMN ws TEXT NOT NULL DEFAULT \'r\'').run(); } catch (e) {}
    // sales pipeline: tags (JSON list) and the reason a client was lost; employee tasks / reminders
    for (const c of ["tags TEXT NOT NULL DEFAULT '[]'", "lost TEXT NOT NULL DEFAULT ''", "pfl TEXT NOT NULL DEFAULT '{}'"]) { try { await env.DB.prepare('ALTER TABLE clients ADD COLUMN ' + c).run(); } catch (e) {} }
    try { await env.DB.batch([env.DB.prepare("CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, ws TEXT NOT NULL DEFAULT 'r', uid TEXT NOT NULL, cid TEXT NOT NULL DEFAULT '', title TEXT NOT NULL, due INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0, done_at INTEGER, created INTEGER NOT NULL, by TEXT NOT NULL DEFAULT '')"), env.DB.prepare('CREATE INDEX IF NOT EXISTS tasks_ws_uid ON tasks (ws, uid, done, due)')]); } catch (e) {}
    // a client can have several numbers and e-mails: `phones` / `emails` are JSON lists (the first is the main one), `pkeys` = ' key key ' of all numbers for matching
    for (const c of ['phones TEXT NOT NULL DEFAULT \'[]\'', 'emails TEXT NOT NULL DEFAULT \'[]\'', 'pkeys TEXT NOT NULL DEFAULT \'\'']) { try { await env.DB.prepare('ALTER TABLE clients ADD COLUMN ' + c).run(); } catch (e) {} }
    try { await env.DB.batch([env.DB.prepare("UPDATE clients SET pkeys = ' ' || pkey || ' ' WHERE pkeys = '' AND pkey <> ''"), env.DB.prepare("UPDATE clients SET phones = json_array(phone) WHERE phones = '[]' AND phone <> ''"), env.DB.prepare("UPDATE clients SET emails = json_array(lower(email)) WHERE emails = '[]' AND email <> ''")]); } catch (e) {}
    // indexes so the 30 s "did anything change?" check and the client / quote lists read a handful of rows instead of scanning both tables
    try { await env.DB.batch(['CREATE INDEX IF NOT EXISTS shares_ws_created ON shares (ws, created)', 'CREATE INDEX IF NOT EXISTS shares_ws_open ON shares (ws, last_open)', 'CREATE INDEX IF NOT EXISTS shares_client ON shares (client_id)', 'CREATE INDEX IF NOT EXISTS clients_ws_upd ON clients (ws, updated)'].map(q => env.DB.prepare(q))); } catch (e) {}
    return r;
  }));
}
/** Any change the fingerprint below cannot see by itself (a client deleted, a quote's client fixed): bump one tiny counter row. */
const bumpCs = (env, ws) => env.DB.prepare("INSERT INTO kv (k, v, rev) VALUES (?, '0', 1) ON CONFLICT(k) DO UPDATE SET rev = rev + 1").bind('cs_' + ws).run().catch(() => {});
/** Tiny fingerprint of the clients + quotes of a workspace: a few index lookups, never a table scan. */
async function csFingerprint(env, ws) {
  const r = await env.DB.prepare("SELECT (SELECT COALESCE(MAX(updated), 0) FROM clients WHERE ws = ?1) AS a, (SELECT COALESCE(MAX(created), 0) FROM shares WHERE ws = ?1) AS b, (SELECT COALESCE(MAX(last_open), 0) FROM shares WHERE ws = ?1) AS c, COALESCE((SELECT rev FROM kv WHERE k = ?2), 0) AS d, (SELECT COALESCE(MAX(MAX(created), MAX(COALESCE(taken_at, 0))), 0) FROM inquiries WHERE ws = ?1) AS e").bind(ws, 'cs_' + ws).first().catch(() => null);
  return r ? `${r.a}|${r.b}:${r.c}:${r.d}:${r.e}` : undefined;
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
async function makeToken(env, uid, ws = 'r') { const p = b64u(enc.encode(JSON.stringify({ u: uid, w: ws, exp: Date.now() + TOKEN_DAYS * 864e5 }))); return p + '.' + await hmac(env, p); }
async function readToken(env, req) {
  const m = /^Bearer (.+)\.(.+)$/.exec(req.headers.get('Authorization') || ''); if (!m) return null;
  if (await hmac(env, m[1]) !== m[2]) return null;
  try { const p = JSON.parse(new TextDecoder().decode(unb64u(m[1]))); return p.exp > Date.now() ? { uid: p.u, ws: p.w === 't' ? 't' : 'r' } : null; } catch { return null; }
}

/* ---------- what clients may see ---------- */
/** Status shown to clients: an available unit of a CLOSED launch phase is shown as reserved. */
const effSt = (P, u) => { const ph = u.phase && (P.phases || []).find(x => x.id === u.phase); return ph && !ph.open && u.status === 'available' ? 'reserved' : u.status; };
/* ---------- employee permissions (same defaults as isales/js/core/permissions.js) ---------- */
const normDoc = doc => { for (const u of doc.users || []) u.perms = effPerms(u); return doc; };
const canDo = (a, k) => a.role === 'admin' || effPerms(a)[k] === true;
/** The document sent to one user. Without the "team stats" permission the activity log (who sold / reserved what) only holds his own entries. */
/** The system admin (the company's own maintenance account) is invisible to everyone but himself: his id is removed from every list the server sends. */
const hiddenIds = (doc, actor, ws) => new Set(ws === 'r' && actor?.superAdmin !== true ? (doc.users || []).filter(u => u.superAdmin).map(u => u.id) : []);
const atMs = a => typeof a?.at === 'number' ? a.at : Date.parse(a?.at) || 0;
function publicDoc(doc, rev, ws = 'r', actor = null) {
  const d = { ...doc, rev, resets: {}, pendingEmail: {}, ws }, hide = hiddenIds(doc, actor, ws);
  d.users = doc.users.filter(u => !hide.has(u.id)).map(({ password, oldPassword, ...u }) => ({ ...u, perms: effPerms(u) }));
  if (hide.size) { d.audit = (doc.audit || []).filter(a => !hide.has(a.by)); d.conflicts = (doc.conflicts || []).filter(c => !hide.has(c.by)); d.discounts = (doc.discounts || []).filter(x => !hide.has(x.by)); }
  if (actor && !canDo(actor, 'viewTeamStats')) d.audit = (d.audit || doc.audit || []).filter(a => a.by === actor.id);
  return d;
}

/* ---------- permission check for a save ---------- */
export async function authorize(env, actor, cur, inc) {
  const isAdmin = actor.role === 'admin';
  if (!Array.isArray(inc.users) || !inc.units || !inc.project) return 'badDoc';
  if (isAdmin) {
    { const ph = inc.project.photos || [], fx = x => typeof x?.src === 'string' && x.src.startsWith('assets/');
      if (ph.filter(x => !fx(x)).length > IMG_MAX_PHOTOS) return 'photoLimit';
      const have = new Set(ph.map(x => x.id)); if ((cur.project.photos || []).some(x => fx(x) && !have.has(x.id))) return 'fixedPhoto'; }
    if (inc.project.plan?.northDeg !== cur.project.plan?.northDeg && actor.superAdmin !== true) return 'denied'; // the real north of the project is set by the design company (super admin) only
    if (!inc.users.some(u => u.role === 'admin' && u.active)) return 'lastAdmin';
    if (!same(inc.titles || [], cur.titles || [])) { const t = titlesErr(inc.titles || [], inc.users); if (t) return t; } // job titles: the project admin only (the general manager and everyone else are refused below)
    else { const t = titlesErr(inc.titles || [], inc.users); if (t) return t; }
    return usersErr(actor, cur.users, inc.users, inc.titles || []);
  }
  if (!same(inc.titles || [], cur.titles || [])) return 'denied';
  { const t = titlesErr(inc.titles || [], inc.users); if (t) return t; }
  { const { phases: pa, ...pi } = inc.project, { phases: pb, ...pc } = cur.project; if (!same(pi, pc)) return 'denied'; if (!same(pa || [], pb || []) && !(actor.perms || {}).managePhases) return 'denied'; }
  const byId = new Map(cur.users.map(u => [u.id, u]));
  { const bad = usersErr(actor, cur.users, inc.users, inc.titles || []); if (bad) return bad; } // adding / editing people of a lower level (sales manager -> reps)
  for (const u of inc.users) {
    const old = byId.get(u.id); if (!old) continue; // a new account was checked above
    const { password, oldPassword, ...rest } = u;
    if (u.id !== actor.id) continue;
    for (const k of ['id', 'role', 'title', 'active', 'perms', 'createdAt']) if (!same(rest[k], old[k])) return 'denied';
    if (rest.name !== old.name) return 'denied'; // the display name is set by an admin only
    if (rest.username !== old.username && cur.users.some(x => x.id !== u.id && x.username === rest.username)) return 'userTaken';
    if (rest.email !== old.email && rest.email && cur.users.some(x => x.id !== u.id && x.email && String(x.email).toLowerCase() === String(rest.email).toLowerCase())) return 'emailTaken';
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
      if (same(u[k], o[k]) || (k === 'phase' && !u.phase && !o.phase)) continue;
      if (k === 'status') { if (!(P.statuses || []).includes(u.status)) return 'denied'; }
      else if (k === 'area' || k === 'dims') { if (!P.editArea) return 'denied'; }
      else if (k === 'phase') { if (!P.managePhases) return 'denied'; }
      else if (k === 'sale') { if (u.sale && !(P.statuses || []).includes('sold')) return 'denied'; } // how a unit was sold: only someone who may set «sold»
      else if (!['rev', 'updatedBy', 'updatedAt'].includes(k)) return 'denied';
    }
  }
  if (Object.keys(inc.units).length !== Object.keys(cur.units).length) return 'denied';
  const co = new Map(cur.conflicts.map(c => [c.id, c]));
  for (const c of inc.conflicts) { const o = co.get(c.id); if (o && !same(o, c) && !(actor.role === 'manager' && o.byRole === 'rep')) return 'denied'; }
  return null;
}

/** Store a validated doc: move plain passwords into the hashed table, keep them out of the document. */
async function persist(env, actor, cur, inc, rev, key = 'isales') {
  const pwSets = [];
  inc.users = inc.users.map(({ password, oldPassword, ...u }) => { if (typeof password === 'string' && password.length >= 4) pwSets.push([u.id, password]); return u; });
  inc.resets = {}; inc.pendingEmail = {}; delete inc.ws;
  await externalize(env, inc, key === 'isales_t' ? 't' : 'r'); // an old app may still send embedded photos
  const next = await putKV(env, key, inc, rev);
  if (next == null) return null;
  for (const [uid, pw] of pwSets) await setPw(env, uid, pw);
  const keep = new Set(inc.users.map(u => u.id));
  for (const u of cur?.users || []) if (!keep.has(u.id)) await env.DB.prepare('DELETE FROM creds WHERE uid = ?').bind(u.id).run();
  return next;
}


/* ---------- project images (gallery photos + map): stored one per row, the document keeps only /img/<id> ---------- */
const IMG_MAX_PHOTOS = 30, IMG_MAX_BYTES = 900 * 1024, IMG_MAX_TOTAL = 24 * 1024 * 1024, IMG_FRESH = 10 * 60 * 1000;
const IMG_MIME = ['image/webp', 'image/jpeg', 'image/png'];
const imgId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => ID_CHARS[b % ID_CHARS.length]).join('');
const isData = v => typeof v === 'string' && v.startsWith('data:');
const imgIdsOf = doc => { const P = doc?.project || {}, out = new Set(); for (const v of [...(P.photos || []).map(p => p.src), P.mapImage]) { const m = typeof v === 'string' && /^\/img\/([A-Za-z0-9_-]{8,40})$/.exec(v); if (m) out.add(m[1]); } return out; };
async function storeImage(env, ws, kind, mime, b64, size) {
  const id = imgId(); await env.DB.prepare('INSERT INTO images (id, ws, kind, mime, size, b64, created) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, ws, kind, mime, size, b64, Date.now()).run(); return id;
}
/** Turn any embedded data-URL image of the project (old documents, old cached apps) into image rows. Returns how many were moved. */
async function externalize(env, doc, ws) {
  const P = doc?.project; if (!P) return 0; let n = 0;
  const conv = async (v, kind) => { const m = /^data:(image\/[a-z]+);base64,(.+)$/s.exec(v); if (!m || !IMG_MIME.includes(m[1])) return v; const size = Math.floor(m[2].length * 3 / 4); if (size > 2 * 1024 * 1024) return v; n++; return '/img/' + await storeImage(env, ws, kind, m[1], m[2], size); };
  for (const p of P.photos || []) if (isData(p.src)) p.src = await conv(p.src, 'photo');
  if (isData(P.mapImage)) P.mapImage = await conv(P.mapImage, 'map');
  return n;
}
let imgMigrated = false;
/** One-time safe move of images embedded in the stored documents (a safety copy of the real document is kept first). */
async function migrateImages(env) {
  if (imgMigrated) return; let clean = true;
  for (const [k, ws] of [['isales', 'r'], ['isales_t', 't']]) {
    const c = await getKV(env, k); if (!c) continue; const P = c.doc.project || {};
    if (!(P.photos || []).some(p => isData(p.src)) && !isData(P.mapImage)) continue;
    if (ws === 'r') await env.DB.prepare('INSERT OR REPLACE INTO kv (k, v, rev) VALUES (?, ?, 0)').bind('backup_before_images', JSON.stringify(c.doc)).run();
    if (await externalize(env, c.doc, ws) && await putKV(env, k, c.doc, c.rev) == null) clean = false; // saved meanwhile: try again on the next request
  }
  imgMigrated = clean;
}
/** Delete images no document uses any more (kept 1 day so an upload that is still being saved is safe). */
async function gcImages(env) {
  const used = new Set(); for (const k of ['isales', 'isales_t']) { const c = await getKV(env, k); if (c) imgIdsOf(c.doc).forEach(i => used.add(i)); }
  const { results } = await env.DB.prepare('SELECT id FROM images WHERE created < ?').bind(Date.now() - 864e5).all();
  for (const r of results) if (!used.has(r.id)) await env.DB.prepare('DELETE FROM images WHERE id = ?').bind(r.id).run();
}
/** GET /img/<id>: public, immutable (an id never changes its picture), answered from the edge cache when possible. */
async function imageGet(req, env, ctx, id) {
  const H = { 'Cache-Control': 'public, max-age=31536000, immutable', 'ETag': '"' + id + '"' };
  if (req.headers.get('If-None-Match') === H.ETag) return new Response(null, { status: 304, headers: H });
  const ck = new Request(new URL('/img/' + id, req.url).toString()), cache = typeof caches !== 'undefined' ? caches.default : null;
  const hit = cache && await cache.match(ck).catch(() => null); if (hit) return hit;
  const r = await env.DB.prepare('SELECT mime, b64 FROM images WHERE id = ?').bind(id).first(); if (!r) return new Response('not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const res = new Response(unb64(r.b64), { status: 200, headers: { ...H, 'Content-Type': r.mime } });
  if (cache) ctx?.waitUntil(cache.put(ck, res.clone()).catch(() => {})); return res;
}
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
/** POST /api/isales/img?kind=photo|map (admin only, raw image bytes): returns the URL to put in the document. */
async function imageUpload(req, env, actor, ws, cur) {
  if (actor.role !== 'admin') return json({ err: 'denied' }, 403);
  const kind = new URL(req.url).searchParams.get('kind') === 'map' ? 'map' : 'photo', mime = (req.headers.get('Content-Type') || '').split(';')[0].trim();
  if (!IMG_MIME.includes(mime)) return json({ err: 'badImage' }, 400);
  const buf = new Uint8Array(await req.arrayBuffer()); if (!buf.length) return json({ err: 'badImage' }, 400); if (buf.length > IMG_MAX_BYTES) return json({ err: 'photoBig' }, 413);
  if (kind === 'photo') {
    // forget uploads nobody saved into a document (older than 10 min), then check the limits against what is really in use
    const other = await liveDoc(env, ws === 't' ? 'r' : 't').catch(() => null), used = imgIdsOf(cur.doc); if (other) imgIdsOf(other.doc).forEach(i => used.add(i));
    const { results } = await env.DB.prepare("SELECT id, size, created FROM images WHERE ws = ? AND kind = 'photo'").bind(ws).all(), keep = [];
    for (const r of results) { if (!used.has(r.id) && r.created < Date.now() - IMG_FRESH) await env.DB.prepare('DELETE FROM images WHERE id = ?').bind(r.id).run(); else keep.push(r); }
    if ((cur.doc.project.photos || []).filter(x => !(typeof x?.src === 'string' && x.src.startsWith('assets/'))).length >= IMG_MAX_PHOTOS) return json({ err: 'photoLimit' }, 409);
    if (keep.reduce((a, r) => a + r.size, 0) + buf.length > IMG_MAX_TOTAL) return json({ err: 'photoTotal' }, 409);
  }
  let bin = ''; for (let i = 0; i < buf.length; i += 8192) bin += String.fromCharCode(...buf.subarray(i, i + 8192));
  const id = await storeImage(env, ws, kind, mime, btoa(bin), buf.length); return json({ ok: true, id, src: '/img/' + id });
}

/* ---------- client links (public page /s/<id>) ---------- */
const SHARE_DAYS = 60, ID_CHARS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), b => ID_CHARS[b % ID_CHARS.length]).join('');
const esc = x => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KEYS = { r: 'isales', t: 'isales_t' };
const docCache = { r: { rev: -1, doc: null }, t: { rev: -1, doc: null } };
/** The live doc, re-parsed only when its revision changed (client pages poll it). */
async function liveDoc(env, ws = 'r') {
  const r = await env.DB.prepare('SELECT rev FROM kv WHERE k = ?').bind(KEYS[ws]).first(); if (!r) return null;
  if (docCache[ws].rev !== r.rev) { const c = await getKV(env, KEYS[ws]); if (!c) return null; docCache[ws] = { rev: c.rev, doc: c.doc }; }
  return docCache[ws];
}
async function shareGet(req, env, id) {
  const q = new URL(req.url).searchParams, since = +q.get('rev') || 0;
  const row = await env.DB.prepare('SELECT data, expires, last_open, ws, client_id FROM shares WHERE id = ?').bind(id).first();
  if (!row) return json({ err: 'gone' }, 404);
  if (row.expires < Date.now()) return json({ err: 'gone' }, 410);
  const now = Date.now();
  // only the first load of a page counts as an "open" (not the 30 s refreshes, not link previews); repeats within a minute are ignored
  if (q.get('o') === '1' && !(row.last_open && now - row.last_open < 60000)) await env.DB.prepare('UPDATE shares SET opens = opens + 1, first_open = COALESCE(first_open, ?1), last_open = ?1 WHERE id = ?2').bind(now, id).run();
  // the client opened the quote: a client still marked "new" becomes "interested" (never changes any other status)
  if (q.get('o') === '1' && row.client_id && !(row.last_open && now - row.last_open < 60000)) { try { const c = await clientRow(env, row.client_id); if (c && c.status === 'new') { addEv(c, null, 'auto', { to: 'interested', open: 1 }); c.status = 'interested'; await saveClient(env, c); } } catch (e) {} }
  const live = await liveDoc(env, row.ws); if (!live) return json({ err: 'gone' }, 404);
  if (since === live.rev && q.get('o') !== '1') return json({ unchanged: true, rev: live.rev });
  const share = JSON.parse(row.data), P = live.doc.project, codes = share.items.map(i => i.code);
  const units = {}, pre = new Set();
  for (const c of codes) { const u = live.doc.units[c]; if (u) { units[c] = { floor: u.floor, loc: u.loc, area: u.area, dims: u.dims, status: effSt(live.doc.project, u), acts: u.acts }; pre.add(u.floor + '|' + u.loc + '|'); } }
  const ppm = {}; for (const [k, v] of Object.entries(P.ppm || {})) if ([...pre].some(x => k.startsWith(x))) ppm[k] = v;
  const photoSrc = v => typeof v !== 'string' ? null : /^assets\/photos\/(cover|\d+)\.webp$/.test(v) ? (v.includes('cover') ? 'assets/images/MallCoverImage.webp' : v.replace('assets/photos/', 'assets/images/Mall_images/')) : /^\/img\//.test(v) ? v : null; // the built-in iSALES pictures are the same files iCATALOG already has
  const project = { photos: (P.photos || []).map(x => photoSrc(x.src)).filter(Boolean), name: P.name, floors: (P.floors || []).map(f => ({ code: f.code, name: f.name })), currency: P.currency, plans: P.plans, defaultPlanId: P.defaultPlanId, frequencies: P.frequencies, maintenance: P.maintenance, customPlan: P.customPlan, locations: P.locations, plan: P.plan, ppm };
  return json({ share, now: { project, units }, rev: live.rev });
}
async function shareCreate(req, env, actor, cur, ws) {
  if (!canDo(actor, 'sendToClient')) return json({ err: 'denied' }, 403);
  const b = await req.json().catch(() => null);
  if (!b || !Array.isArray(b.items) || !b.items.length || b.items.length > 40) return json({ err: 'badShare' }, 400);
  const items = []; const codes = [];
  for (const it of b.items) {
    const u = cur.doc.units[it?.code]; if (!u) return json({ err: 'badUnit' }, 400);
    items.push({ code: it.code, disc: Math.max(0, Math.min(100, +it.disc || 0)), picks: Array.isArray(it.picks) ? it.picks.slice(0, 12) : [] }); codes.push(it.code);
  }
  const at = Date.now(), data = JSON.stringify({ v: 1, lang: b.lang === 'en' ? 'en' : 'ar', name: cur.doc.project.name, rep: actor.name, at, items, snap: b.snap || {}, snapPlans: b.snapPlans || {} });
  if (data.length > 64000) return json({ err: 'tooBig' }, 413);
  // only the shared page expires: its content is wiped, the row (who/when/units/opens) stays forever for reports
  await env.DB.prepare("UPDATE shares SET data = '' WHERE expires < ? AND data != ''").bind(at).run();
  const id = newId(), exp = at + SHARE_DAYS * 864e5;
  const cl = await upsertClient(env, actor, b.client ? { ...b.client, status: 'quoted' } : b.client, at, ws);
  if (cl.dup?.err) return json({ err: cl.dup.err }, 400);
  if (cl.id && cl.existed) { try { const c = await clientRow(env, cl.id); if (c && ['new', 'interested'].includes(c.status)) { addEv(c, actor, 'auto', { to: 'quoted' }); c.status = 'quoted'; await saveClient(env, c); } } catch (e) {} }
  await env.DB.prepare('INSERT INTO shares (id, created, expires, uid, n, codes, ch, data, client_id, cname, cphone, ws) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(id, at, exp, actor.id, items.length, codes.join(','), null, data, cl.id || null, cl.name || null, cl.phone || null, ws).run();
  return json({ ok: true, id, url: new URL('/s/' + id, req.url).href, expires: exp, client: cl.id ? { id: cl.id, name: cl.name } : null, dup: cl.dup || null });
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
async function shareList(env, actor, ws, since = 0, hide = new Set()) {
  const own = !canDo(actor, 'viewTeamQuotes'); // without the permission an employee sees only his own quotes
  const COLS = 's.id, s.created, s.expires, s.uid, s.n, s.codes, s.ch, s.opens, s.first_open, s.last_open, s.client_id, CASE WHEN s.client_id IS NOT NULL THEN c.name ELSE s.cname END AS cname, CASE WHEN s.client_id IS NOT NULL THEN c.phone ELSE s.cphone END AS cphone, c.meeting AS meet FROM shares s LEFT JOIN clients c ON c.id = s.client_id';
  const at = Date.now(); let results;
  if (since > 0) {
    // delta: only the quotes created, opened, or whose client changed since the device's last copy (index lookups, a handful of rows)
    const U = own ? ' AND s.uid = ?3' : '', args = own ? [ws, since, actor.id] : [ws, since];
    ({ results } = await env.DB.prepare(`SELECT ${COLS} WHERE s.ws = ?1 AND s.created > ?2${U} UNION SELECT ${COLS} WHERE s.ws = ?1 AND s.last_open > ?2${U} UNION SELECT ${COLS} WHERE s.ws = ?1${U} AND s.client_id IN (SELECT id FROM clients WHERE ws = ?1 AND updated > ?2) LIMIT 1000`).bind(...args).all());
  } else { // the newest 4000 (own quotes only without the team permission)
    ({ results } = await env.DB.prepare(`SELECT ${COLS} WHERE s.ws = ?1${own ? ' AND s.uid = ?2' : ''} ORDER BY s.created DESC LIMIT 4000`).bind(...(own ? [ws, actor.id] : [ws])).all());
  }
  return json({ shares: results.filter(r => !hide.has(r.uid)).map(r => ({ ...r, codes: r.codes.split(',') })), at, delta: since > 0 });
}


/* ---------- clients (follow-up) ---------- */
const CL_STATUS = ['new', 'interested', 'quoted', 'viewing', 'negotiating', 'reserved', 'sold', 'notint'], LOST = ['price', 'competitor', 'postponed', 'location', 'payment', 'noanswer', 'other'], MEETS = ['', 'office', 'phone'];
/** Phone as a comparison key: digits only, leading 00 / country code 20 / 0 removed, so 010..., +2010... and 2010... are the same number. */
const phoneKey = p => { let d = String(p || '').replace(/[٠-٩]/g, c => c.charCodeAt(0) - 1632).replace(/[۰-۹]/g, c => c.charCodeAt(0) - 1776).replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); if (d.startsWith('20') && d.length === 12) d = d.slice(2); if (d.startsWith('0')) d = d.slice(1); return d; };
const phoneOk = p => { const k = phoneKey(p); return k.length >= 7 && k.length <= 15; };
const clean = (v, n = 200) => String(v ?? '').trim().slice(0, n);
const canSeeAll = a => canDo(a, 'viewClients'); // without the permission an employee sees and edits only his own clients
const canEditClient = (a, c) => c.uid === a.id || canSeeAll(a);
const addEv = (c, actor, t, extra = {}) => { const ev = JSON.parse(c.events || '[]'); ev.push({ at: Date.now(), t, by: actor?.name || '', ...(actor?.id && actor.id !== 'catalog' ? { uid: actor.id } : {}), ...extra }); c.events = JSON.stringify(ev.slice(-300)); };
const FU_CH = ['call', 'wa', 'mail', 'meet'];
const CL_COLS = 'id, uid, name, phone, email, phones, emails, meeting, source, status, follow, notes, calls, unit, events, created, updated, sold_at, seen, tags, lost, pfl';
const clientRow = async (env, id) => env.DB.prepare(`SELECT ${CL_COLS} FROM clients WHERE id = ?`).bind(id).first();
const emailOk = e => /^[A-Za-z0-9._%+'-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/.test(e), cleanEmail = v => clean(v, 120).toLowerCase();
const cleanTags = v => [...new Set((Array.isArray(v) ? v : String(v || '').split(/[,،;\n]+/)).map(x => clean(x, 24)).filter(Boolean))].slice(0, 8);
const lj = v => { try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
const splitList = v => (Array.isArray(v) ? v : String(v || '').split(/[,،;\n]+/)).map(x => String(x).trim()).filter(Boolean);
/** Main number/e-mail first, then the others, no repeats. */
function normContacts(c) {
  const ph = [], seen = new Set(); for (const x of [c.phone, ...lj(c.phones)]) { const k = phoneKey(x); if (x && k && !seen.has(k)) { seen.add(k); ph.push(x); } }
  const em = [...new Set([c.email, ...lj(c.emails)].map(x => String(x || '').toLowerCase()).filter(Boolean))];
  c.phones = JSON.stringify(ph); c.emails = JSON.stringify(em); c.phone = ph[0] || ''; c.email = em[0] || ''; c.pkeys = ph.length ? ' ' + ph.map(phoneKey).join(' ') + ' ' : '';
}
/** Another client of the workspace who already has this e-mail (main or extra). */
const emailDup = (env, ws, id, e) => env.DB.prepare('SELECT id, uid, name FROM clients WHERE ws = ? AND id <> ? AND (lower(email) = ? OR emails LIKE ?)').bind(ws, id, e, '%"' + e.replace(/[%_"]/g, '') + '"%').first();
const saveClient = (env, c) => { normContacts(c); return env.DB.prepare('UPDATE clients SET phones=?, emails=?, pkeys=?, uid=?, name=?, phone=?, pkey=?, email=?, meeting=?, source=?, status=?, follow=?, notes=?, calls=?, unit=?, events=?, updated=?, sold_at=?, seen=?, tags=?, lost=?, pfl=? WHERE id=?')
  .bind(c.phones, c.emails, c.pkeys, c.uid, c.name, c.phone, phoneKey(c.phone), c.email, c.meeting, c.source, c.status, c.follow ?? null, c.notes, c.calls, c.unit, c.events, Date.now(), c.sold_at ?? null, c.seen, c.tags || '[]', c.lost || '', c.pfl || '{}', c.id).run(); };
/** Find or create the client typed on the send screen. A client is matched by ANY of his numbers or e-mails, whoever added him; a new number / e-mail of an existing client is added to his lists. Name is required, plus a number or an e-mail. */
async function upsertClient(env, actor, inp, at, ws) {
  const name = clean(inp?.name, 120), phone = clean(inp?.phone, 30), email = cleanEmail(inp?.email), meeting = MEETS.includes(inp?.meeting) ? inp.meeting : '', source = clean(inp?.source, 40), origin = ['catalog', 'direct'].includes(inp?.origin) ? inp.origin : 'isales', stage = CL_STATUS.includes(inp?.status) && inp.status !== 'notint' ? inp.status : 'new';
  if (!name && !phone && !email) return {};
  if (!name) return { dup: { err: 'nameEmpty' } };
  if (!phone && !email) return { dup: { err: 'contactEmpty' } };
  if (phone && !phoneOk(phone)) return { dup: { err: 'phoneBad' } };
  if (email && !emailOk(email)) return { dup: { err: 'emailBad' } };
  let row = null;
  if (phone) row = await env.DB.prepare(`SELECT ${CL_COLS} FROM clients WHERE ws = ? AND (pkey = ? OR pkeys LIKE ?)`).bind(ws, phoneKey(phone), '% ' + phoneKey(phone) + ' %').first();
  if (!row && email) row = await env.DB.prepare(`SELECT ${CL_COLS} FROM clients WHERE ws = ? AND (lower(email) = ? OR emails LIKE ?)`).bind(ws, email, '%"' + email.replace(/[%_"]/g, '') + '"%').first();
  if (row) { let ch = false; if (phone && !lj(row.phones).some(x => phoneKey(x) === phoneKey(phone)) && phoneKey(row.phone) !== phoneKey(phone)) { row.phones = JSON.stringify([...lj(row.phones), phone]); ch = true; } if (email && !lj(row.emails).includes(email) && row.email !== email) { row.emails = JSON.stringify([...lj(row.emails), email]); ch = true; }
    if (!row.name) { row.name = name; ch = true; } if (meeting && meeting !== row.meeting) { row.meeting = meeting; ch = true; addEv(row, actor, 'meet', { to: meeting }); } if (source && !row.source) { row.source = source; ch = true; } if (ch) await saveClient(env, row); return { id: row.id, name: row.name, phone: row.phone, email: row.email, uid: row.uid, existed: true }; }
  const id = 'c' + newId(), c = { id, uid: actor.id, name, phone, email, phones: '[]', emails: '[]', meeting, source, status: stage, follow: null, notes: '', calls: 0, unit: '', events: '[]', sold_at: null, seen: 1 };
  addEv(c, actor, 'created'); normContacts(c);
  await env.DB.prepare('INSERT INTO clients (id, uid, name, phone, pkey, email, phones, emails, pkeys, meeting, source, status, follow, notes, calls, unit, events, created, updated, sold_at, seen, ws) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, \'\', 0, \'\', ?, ?, ?, NULL, 1, ?)').bind(id, actor.id, name, c.phone, phoneKey(c.phone), c.email, c.phones, c.emails, c.pkeys, meeting, source, stage, c.events, at, at, ws).run();
  if (origin !== 'isales') await env.DB.prepare('UPDATE clients SET origin = ? WHERE id = ?').bind(origin, id).run(); // where he came from: catalog, direct (added by hand in the dashboard), isales (typed on the send screen); import rows are 'import'
  return { id, name, phone: c.phone, email: c.email };
}
/** Client list for the dashboard. No parameters: the newest 1000 (by last change). `before`: the next older page. `since`: only what changed after that time (new / edited clients, clients whose quotes were sent or opened).
 *  `q`: search the whole database for a name, number or e-mail (so a client older than the loaded pages can still be found). */
async function clientList(env, actor, ws, hide, p = {}) {
  const lim = Math.max(1, Math.min(1000, +p.limit || 1000)); let where = 'c.ws = ?1', args = [ws], order = ' ORDER BY c.updated DESC LIMIT ' + (lim + 1);
  if (p.since > 0) { where += ' AND c.id IN (SELECT id FROM clients WHERE ws = ?1 AND updated > ?2 UNION SELECT client_id FROM shares WHERE ws = ?1 AND last_open > ?2 UNION SELECT client_id FROM shares WHERE ws = ?1 AND created > ?2)'; args.push(p.since); order = ' ORDER BY c.updated DESC LIMIT 1000'; }
  else if (p.before > 0) { where += ' AND c.updated < ?2'; args.push(p.before); }
  else if (p.q) { const t = '%' + String(p.q).trim().slice(0, 40).replace(/[%_]/g, '') + '%', k = '%' + phoneKey(p.q) + '%'; where += ' AND (c.name LIKE ?2 OR c.phone LIKE ?2 OR lower(c.email) LIKE ?2 OR c.emails LIKE ?2 OR (?3 <> \'%%\' AND c.pkeys LIKE ?3))'; args.push(t, k); order = ' ORDER BY c.updated DESC LIMIT 200'; }
  const at = Date.now(), q = env.DB.prepare(`SELECT c.*, (SELECT COUNT(*) FROM shares s WHERE s.client_id = c.id) AS offers, (SELECT COALESCE(SUM(n), 0) FROM shares s WHERE s.client_id = c.id) AS units_n, (SELECT MIN(first_open - created) FROM shares s WHERE s.client_id = c.id AND first_open IS NOT NULL) AS gap, (SELECT MAX(created) FROM shares s WHERE s.client_id = c.id) AS last_sent, (SELECT ch FROM shares s WHERE s.client_id = c.id ORDER BY created DESC LIMIT 1) AS last_ch, (SELECT GROUP_CONCAT(codes) FROM shares s WHERE s.client_id = c.id) AS sent_codes, (SELECT GROUP_CONCAT(DISTINCT uid) FROM shares s WHERE s.client_id = c.id) AS senders, (SELECT COALESCE(SUM(opens), 0) FROM shares s WHERE s.client_id = c.id) AS opens_n, (SELECT MAX(last_open) FROM shares s WHERE s.client_id = c.id) AS last_open FROM clients c WHERE ${where}${order}`);
  const { results } = await q.bind(...args).all();
  const more = !p.since && !p.q && results.length > lim; if (more) results.pop();
  const du = (await liveDoc(env, ws))?.doc?.users || [], byName = new Map(du.map(u => [u.name, u.id])), isU = new Set(du.map(u => u.id));
  /** Every employee who dealt with the client, in order of first contact: from the history (who did what), the quotes he sent and the current owner. */
  const staffOf = r => { const out = []; const add = id => { if (id && isU.has(id) && !hide.has(id) && !out.includes(id)) out.push(id); }; for (const e of lj(r.events)) add(e.uid || (e.t !== 'auto' && e.by !== 'iCATALOG' ? byName.get(e.by) : null)); for (const id of (r.senders || '').split(',')) add(id); add(r.uid); return out; };
  return json({ clients: results.filter(r => !hide.has(r.uid)).map(({ events, pkey, pkeys, ...r }) => ({ ...r, staff: staffOf({ events, senders: r.senders, uid: r.uid }), ...fuStats(events), sent_codes: [...new Set((r.sent_codes || '').split(',').filter(Boolean))], senders: (r.senders || '').split(',').filter(Boolean), phones: lj(r.phones), emails: lj(r.emails), tags: lj(r.tags), pfl: (() => { try { return JSON.parse(r.pfl || '{}'); } catch { return {}; } })() })), at, delta: p.since > 0, more, ...(p.since > 0 ? { n: await clientCount(env, ws, hide) } : {}) });
}
/** Number of clients the caller can see (sent with every delta so a device can tell that a client was deleted or the demo data was reset, which a delta cannot show). */
async function clientCount(env, ws, hide) {
  const hid = [...hide].filter(i => /^[\w-]+$/.test(i)).map(i => `'${i}'`).join(',');
  return (await env.DB.prepare(`SELECT COUNT(*) n FROM clients WHERE ws = ?${hid ? ` AND uid NOT IN (${hid})` : ''}`).bind(ws).first())?.n || 0;
}
/** Follow-up counts per channel and the date of the last one, from the client's history (old «call» entries count as calls). */
function fuStats(events) { const fu = { call: 0, wa: 0, mail: 0, meet: 0 }; let last = 0, first = 0; for (const e of lj(events)) { if (e.t === 'call') { fu.call++; last = Math.max(last, e.at); first = first ? Math.min(first, e.at) : e.at; } else if (e.t === 'fu' && fu[e.ch] != null) { fu[e.ch]++; last = Math.max(last, e.at); first = first ? Math.min(first, e.at) : e.at; } } return { fu, last_fu: last || null, first_fu: first || null }; }
/** Unit statuses changed in a saved doc: clients linked to those units follow (reserved -> reserved, sold -> sold). */
async function syncClientsWithUnits(env, oldDoc, newDoc, ws) {
  for (const [code, u] of Object.entries(newDoc.units || {})) {
    const o = oldDoc?.units?.[code]; if (!o || o.status === u.status) continue;
    const { results } = await env.DB.prepare(`SELECT ${CL_COLS} FROM clients WHERE unit = ? AND ws = ?`).bind(code, ws).all();
    if (u.status === 'available') { // the unit is free again: it is released from the client, and a reserved / sold status that came from it goes back to "interested"
      for (const c of results) { const back = ['reserved', 'sold'].includes(c.status); addEv(c, null, 'unlink', { code, from: back ? c.status : '', to: back ? 'interested' : '' }); c.unit = ''; if (back) { c.status = 'interested'; c.sold_at = null; } await saveClient(env, c); }
      continue;
    }
    if (!['reserved', 'sold'].includes(u.status)) continue;
    for (const c of results) {
      const open = ['new', 'interested', 'quoted', 'viewing', 'negotiating'].includes(c.status), upSold = u.status === 'sold' && !['sold', 'notint'].includes(c.status);
      if (!(u.status === 'reserved' ? open : upSold)) continue;
      addEv(c, null, 'auto', { to: u.status, unit: code }); c.status = u.status; if (u.status === 'sold') c.sold_at = Date.now(); await saveClient(env, c);
    }
  }
}

/* ---------- catalog requests ("request a viewing / call" from iCATALOG) ---------- */
const hashIp = async req => { const ip = req.headers.get('cf-connecting-ip') || 'x', d = await crypto.subtle.digest('SHA-256', enc.encode('inq|' + ip)); return b64u(d).slice(0, 16); };
/** Public form of the catalog. Spam protection: hidden field, minimum fill time, per-visitor + global hourly limits, strict validation. Never trusts the client about the workspace (always the real one). */
async function inquiryCreate(req, env) {
  const b = await req.json().catch(() => null); if (!b || typeof b !== 'object') return json({ err: 'bad' }, 400);
  if (b.hpx) return json({ ok: true }); // the hidden field is filled only by bots: pretend success (named so browsers / phones never auto-fill it; the old name `website` is no longer checked because autofill could silently drop real requests)
  if (!(+b.t >= 2500)) return json({ err: 'tooFast' }, 429);
  const name = clean(b.name, 80), phone = clean(b.phone, 30), email = cleanEmail(b.email), msg = clean(b.msg, 1000), unit = clean(b.unit, 20);
  if (name.length < 2) return json({ err: 'nameEmpty' }, 400);
  if (!phoneOk(phone)) return json({ err: 'phoneBad' }, 400);
  if (email && !emailOk(email)) return json({ err: 'emailBad' }, 400);
  const ws = 'r', live = await liveDoc(env, ws); if (unit && !(live?.doc?.units && live.doc.units[unit])) return json({ err: 'badUnit' }, 400);
  const ipk = await hashIp(req), since = Date.now() - 3600e3;
  const lim = await env.DB.prepare('SELECT SUM(ipk = ?1) a, COUNT(*) b FROM inquiries WHERE ws = ?2 AND created > ?3').bind(ipk, ws, since).first();
  if ((lim?.a || 0) >= 3 || (lim?.b || 0) >= 40) return json({ err: 'limit' }, 429);
  const at = Date.now(), id = 'q' + newId();
  await env.DB.prepare('INSERT INTO inquiries (id, ws, created, name, phone, email, msg, unit, status, client_id, ipk) VALUES (?, ?, ?, ?, ?, ?, ?, ?, \'new\', NULL, ?)').bind(id, ws, at, name, phone, email, msg, unit, ipk).run();
  await bumpCs(env, ws);
  const doc = live?.doc || { users: [] }; let auto = null;
  try { auto = await autoAssign(env, ws, doc, id); } catch (e) { console.error('autoAssign', e); }
  if (!auto) try { const holders = (doc.users || []).filter(u => u.active && !u.superAdmin && canDo(u, 'viewCatalog')).map(u => u.id); await notifyUids(env, ws, holders, { title: 'iSALES', body: `طلب جديد من iCATALOG: ${name}${unit ? ' — الوحدة ' + unit : ''}`, tab: 'inquiries', tag: 'inq:' + id }); } catch (e) { console.error('push', e); } // whoever may see the catalog requests
  return json({ ok: true });
}
/** Catalog requests never become clients by themselves: only admin and employees with «viewCatalog» see them, and assign each one to an employee (by hand, or automatically in rotation). */
const INQ_DEF = { mode: 'manual', scope: 'all', ids: [] };
const inqSettings = async (env, ws) => { const r = await getKV(env, 'inqdist_' + ws); const o = { ...INQ_DEF, ...(r?.doc || {}) }; o.mode = o.mode === 'auto' ? 'auto' : 'manual'; o.scope = o.scope === 'pick' ? 'pick' : 'all'; o.ids = Array.isArray(o.ids) ? o.ids.map(String) : []; return o; };
/** Employees a request can be given to: active, not the hidden system admin. */
const assignable = doc => (doc.users || []).filter(u => u.active !== false && !u.superAdmin);
/** Gives request `qid` to employee `to`: the request is closed (atomic), the client is created in his list as «عميل جديد» (or the existing client with that number / e-mail is moved to him) and he is notified. Returns null when somebody already did it. */
async function assignInquiry(env, ws, doc, qid, to, by) {
  const at = Date.now(), r = await env.DB.prepare("UPDATE inquiries SET status = 'done', taken_by = ?, taken_at = ? WHERE id = ? AND ws = ? AND status = 'new'").bind(to.id, at, qid, ws).run();
  if (r.meta.changes !== 1) return null;
  const q = await env.DB.prepare('SELECT name, phone, email, msg, unit FROM inquiries WHERE id = ?').bind(qid).first();
  const cl = await upsertClient(env, to, { name: q.name, phone: q.phone, email: q.email, source: '', origin: 'catalog', status: 'new' }, at, ws);
  let cid = cl.id || null;
  if (cid) {
    const c = await clientRow(env, cid);
    if (c) {
      addEv(c, { id: 'catalog', name: 'iCATALOG' }, 'note', { text: `طلب من iCATALOG${q.unit ? ' — الوحدة ' + q.unit : ' — طلب عام'}${q.msg ? ': ' + q.msg : ''}`.slice(0, 400) });
      addEv(c, by || to, 'inq', { to: to.id });
      if (c.uid !== to.id) c.uid = to.id; c.seen = 0; await saveClient(env, c);
      await env.DB.prepare("UPDATE clients SET origin = 'catalog' WHERE id = ? AND origin <> 'catalog'").bind(c.id).run();
    }
    await env.DB.prepare('UPDATE inquiries SET client_id = ? WHERE id = ?').bind(cid, qid).run();
  }
  await bumpCs(env, ws);
  try { await notifyUids(env, ws, [to.id], { title: 'iSALES', body: `عميل جديد جالك: ${q.name}${q.unit ? ' — الوحدة ' + q.unit : ''}`, tab: 'clients', tag: 'inqa:' + qid }); } catch (e) { console.error('push', e); }
  return { client_id: cid };
}
/** Automatic mode: the next employee in the rotation gets the request. The pointer moves atomically in D1, so two requests at the same moment never go to the same employee. */
async function autoAssign(env, ws, doc, qid) {
  const st = await inqSettings(env, ws); if (st.mode !== 'auto') return null;
  const pool = assignable(doc).filter(u => st.scope === 'pick' ? st.ids.includes(u.id) : u.role === 'rep'); if (!pool.length) return null;
  const row = await env.DB.prepare('INSERT INTO inq_rot (ws, ptr) VALUES (?, 1) ON CONFLICT(ws) DO UPDATE SET ptr = ptr + 1 RETURNING ptr').bind(ws).first();
  const to = pool[((row?.ptr || 1) - 1) % pool.length];
  return assignInquiry(env, ws, doc, qid, to, null);
}
async function inquiryApi(req, env, actor, path, ws, doc) {
  const hide = hiddenIds(doc, actor, ws), nm = id => hide.has(id) ? '—' : (doc.users.find(u => u.id === id)?.name || '—');
  if (!canDo(actor, 'viewCatalog')) return json({ err: 'denied' }, 403);
  if (path === 'inquiries' && req.method === 'GET') {
    const { results } = await env.DB.prepare('SELECT id, created, name, phone, email, msg, unit, status, taken_by, taken_at, client_id FROM inquiries WHERE ws = ? ORDER BY created DESC LIMIT 1000').bind(ws).all();
    return json({ items: results.map(r => ({ ...r, by: r.taken_by ? nm(r.taken_by) : '', mine: r.taken_by === actor.id })), settings: await inqSettings(env, ws), staff: assignable(doc).filter(u => !hide.has(u.id)).map(u => ({ id: u.id, name: u.name, role: u.role })), at: Date.now() });
  }
  if (path === 'inquiries/settings' && req.method === 'POST') {
    const b = await req.json().catch(() => ({})), valid = new Set(assignable(doc).map(u => u.id));
    const st = { mode: b.mode === 'auto' ? 'auto' : 'manual', scope: b.scope === 'pick' ? 'pick' : 'all', ids: (Array.isArray(b.ids) ? b.ids : []).map(String).filter(i => valid.has(i)) };
    await env.DB.prepare('INSERT INTO kv (k, v, rev) VALUES (?, ?, 1) ON CONFLICT(k) DO UPDATE SET v = excluded.v, rev = rev + 1').bind('inqdist_' + ws, JSON.stringify(st)).run();
    return json({ ok: true, settings: st });
  }
  const d = /^inquiry\/(q[A-Za-z0-9]{6,32})\/delete$/.exec(path);
  if (d && req.method === 'POST') { const r = await env.DB.prepare('DELETE FROM inquiries WHERE id = ? AND ws = ?').bind(d[1], ws).run(); return r.meta?.changes ? json({ ok: true }) : json({ err: 'notFound' }, 404); } // a client already created from the request stays
  const m = /^inquiry\/(q[A-Za-z0-9]{6,32})\/assign$/.exec(path); if (!m || req.method !== 'POST') return json({ err: 'notFound' }, 404);
  const b = await req.json().catch(() => ({})), to = assignable(doc).find(u => u.id === String(b.uid));
  if (!to) return json({ err: 'badUser' }, 400);
  const r = await assignInquiry(env, ws, doc, m[1], to, actor);
  if (!r) { const q = await env.DB.prepare('SELECT status, taken_by FROM inquiries WHERE id = ? AND ws = ?').bind(m[1], ws).first(); return q ? json({ err: 'taken', by: nm(q.taken_by) }, 409) : json({ err: 'notFound' }, 404); }
  return json({ ok: true });
}
/** Rows read from an Excel / CSV file (at most 300 per request): a row whose number or e-mail already belongs to a client is MERGED into him (new numbers / e-mails / tags are added, empty fields filled, nothing is overwritten); the others become new clients owned by the importer. */
async function importClients(req, env, actor, ws, doc, allowed) {
  if (!allowed) return json({ err: 'denied' }, 403);
  const b = await req.json().catch(() => ({})), rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, 300), dflt = CL_STATUS.includes(b.stage) && b.stage !== 'notint' ? b.stage : 'new', out = { added: 0, merged: 0, skipped: 0, bad: [], skips: [] }, srcIds = new Set((doc.project.clientSources || []).map(x => x.id));
  const nameBySrc = new Map((doc.project.clientSources || []).flatMap(x => [[String(x.ar).trim(), x.id], [String(x.en).trim().toLowerCase(), x.id]]));
  let i = 0;
  for (const r of rows) { i++;
    const name = clean(r.name, 120), phones = splitList(r.phones ?? r.phone), emails = splitList(r.emails ?? r.email).map(x => x.toLowerCase()), tags = cleanTags(r.tags), notes = clean(r.notes, 2000);
    const st = CL_STATUS.includes(r.status) && r.status !== 'notint' ? r.status : dflt;
    const src = srcIds.has(r.source) ? r.source : nameBySrc.get(clean(r.source, 40).toLowerCase()) || nameBySrc.get(clean(r.source, 40)) || '';
    const skip = why => { out.skipped++; out.bad.push(i); out.skips.push({ row: i, why }); };
    if (!name) { skip('noName'); continue; } if (!phones.length && !emails.length) { skip('noContact'); continue; }
    if (phones.some(x => !phoneOk(x))) { skip('badPhone'); continue; } if (emails.some(x => !emailOk(x))) { skip('badEmail'); continue; }
    let row = null;
    for (const p of phones) { row = await env.DB.prepare(`SELECT ${CL_COLS} FROM clients WHERE ws = ? AND (pkey = ? OR pkeys LIKE ?)`).bind(ws, phoneKey(p), '% ' + phoneKey(p) + ' %').first(); if (row) break; }
    if (!row) for (const e of emails) { row = await env.DB.prepare(`SELECT ${CL_COLS} FROM clients WHERE ws = ? AND (lower(email) = ? OR emails LIKE ?)`).bind(ws, e, '%"' + e.replace(/[%_"]/g, '') + '"%').first(); if (row) break; }
    if (row) {
      row.phones = JSON.stringify([...lj(row.phones), ...(row.phone ? [row.phone] : []), ...phones]); row.emails = JSON.stringify([...lj(row.emails), ...(row.email ? [row.email] : []), ...emails]);
      if (!row.phone) row.phone = ''; if (!row.source && src) row.source = src; if (notes && !row.notes.includes(notes)) row.notes = (row.notes ? row.notes + '\n' : '') + notes; const t = cleanTags([...lj(row.tags), ...tags]); row.tags = JSON.stringify(t);
      addEv(row, actor, 'import', {}); await saveClient(env, row); out.merged++; continue;
    }
    const id = 'c' + newId(), at = Date.now(), c = { id, uid: actor.id, name, phone: '', email: '', phones: JSON.stringify(phones), emails: JSON.stringify(emails), pkeys: '', meeting: '', source: src, status: st, follow: null, notes, calls: 0, unit: '', events: '[]', sold_at: null, seen: 1, tags: JSON.stringify(tags), lost: '', status: st };
    normContacts(c); addEv(c, actor, 'created', { imp: 1 });
    await env.DB.prepare("INSERT INTO clients (id, uid, name, phone, pkey, email, phones, emails, pkeys, meeting, source, status, follow, notes, calls, unit, events, created, updated, sold_at, seen, ws, tags, lost, origin) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, NULL, ?, 0, '', ?, ?, ?, NULL, 1, ?, ?, '', 'import')").bind(id, actor.id, name, c.phone, phoneKey(c.phone), c.email, c.phones, c.emails, c.pkeys, src, st, notes, c.events, at, at, ws, c.tags).run();
    out.added++;
  }
  await bumpCs(env, ws); return json({ ok: true, ...out });
}
/** Employee tasks / reminders ("call him today"): own tasks; managers and anyone who may see all clients also see the team's and can assign. */
async function taskApi(req, env, actor, path, ws, doc, hide, all) {
  const hid = [...hide].filter(i => /^[\w-]+$/.test(i)).map(i => `'${i}'`).join(',');
  if (path === 'tasks' && req.method === 'GET') {
    const since = Date.now() - 14 * 864e5, own = all ? '' : ' AND t.uid = ?', { results } = await env.DB.prepare(`SELECT t.id, t.uid, t.cid, t.title, t.due, t.done, t.done_at, t.created, t.by, c.name AS cname, c.phone AS cphone FROM tasks t LEFT JOIN clients c ON c.id = t.cid WHERE t.ws = ?${own}${hid ? ` AND t.uid NOT IN (${hid})` : ''} AND (t.done = 0 OR t.done_at > ${since}) ORDER BY t.done, t.due LIMIT 1000`).bind(...(all ? [ws] : [ws, actor.id])).all();
    return json({ tasks: results });
  }
  if (req.method !== 'POST') return json({ err: 'notFound' }, 404);
  const b = await req.json().catch(() => ({})), at = Date.now();
  const link = async (cid, what) => { if (!cid) return; const c = await clientRow(env, cid); if (c) { addEv(c, actor, 'task', { text: what.slice(0, 120) }); await saveClient(env, c); } };
  if (path === 'task') {
    const title = clean(b.title, 200), due = +b.due, uid = b.uid && all ? String(b.uid) : actor.id;
    if (!title) return json({ err: 'nameEmpty' }, 400); if (!(due > 0)) return json({ err: 'badField' }, 400); if (!doc.users.some(u => u.id === uid && u.active !== false) || hide.has(uid)) return json({ err: 'badField' }, 400);
    let cid = ''; if (b.cid) { const c = await clientRow(env, String(b.cid)); if (!c || (await env.DB.prepare('SELECT ws FROM clients WHERE id = ?').bind(c.id).first())?.ws !== ws || (!all && c.uid !== actor.id)) return json({ err: 'clientNotFound' }, 404); cid = c.id; }
    const n = (await env.DB.prepare('SELECT COUNT(*) n FROM tasks WHERE ws = ? AND uid = ? AND done = 0').bind(ws, uid).first())?.n || 0; if (n >= 300) return json({ err: 'taskLimit' }, 409);
    const id = 't' + newId(); await env.DB.prepare('INSERT INTO tasks (id, ws, uid, cid, title, due, done, created, by) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)').bind(id, ws, uid, cid, title, due, at, actor.id).run();
    await link(cid, title); await bumpCs(env, ws); return json({ ok: true, id });
  }
  const m = /^task\/(t[A-Za-z0-9]{4,32})$/.exec(path); if (!m) return json({ err: 'notFound' }, 404);
  const t = await env.DB.prepare('SELECT id, uid, cid, title, due, done FROM tasks WHERE id = ? AND ws = ?').bind(m[1], ws).first(); if (!t) return json({ err: 'notFound' }, 404);
  if (t.uid !== actor.id && !all) return json({ err: 'denied' }, 403);
  if (b.delete) { await env.DB.prepare('DELETE FROM tasks WHERE id = ?').bind(t.id).run(); await bumpCs(env, ws); return json({ ok: true }); }
  const title = 'title' in b ? clean(b.title, 200) : t.title, due = 'due' in b ? +b.due : t.due, done = 'done' in b ? (b.done ? 1 : 0) : t.done;
  if (!title || !(due > 0)) return json({ err: 'badField' }, 400);
  await env.DB.prepare('UPDATE tasks SET title = ?, due = ?, done = ?, done_at = ? WHERE id = ?').bind(title, due, done, done ? at : null, t.id).run();
  if (done && !t.done) await link(t.cid, '✔ ' + title); await bumpCs(env, ws); return json({ ok: true });
}
async function clientApi(req, env, actor, path, ws) {
  const doc = (await liveDoc(env, ws)).doc, hide = hiddenIds(doc, actor, ws), name = id => hide.has(id) ? '—' : (doc.users.find(u => u.id === id)?.name || '—');
  if (path === 'clients' && req.method === 'GET') { const u = new URL(req.url).searchParams; return clientList(env, actor, ws, hide, { since: +u.get('since') || 0, before: +u.get('before') || 0, q: (u.get('q') || '').trim(), limit: u.get('limit') }); }
  if (path === 'client/names' && req.method === 'GET') {
    const hid = [...hiddenIds(doc, actor, ws)].filter(i => /^[\w-]+$/.test(i)).map(i => `'${i}'`).join(','), own = (canSeeAll(actor) ? '' : ' AND uid = ?') + (hid ? ` AND uid NOT IN (${hid})` : ''), { results } = await env.DB.prepare('SELECT name, phone, phones, emails FROM clients WHERE ws = ? AND name <> \'\'' + own + ' ORDER BY updated DESC LIMIT 3000').bind(...(canSeeAll(actor) ? [ws] : [ws, actor.id])).all();
    return json({ names: results.map(r => ({ name: r.name, phone: r.phone, phones: lj(r.phones), emails: lj(r.emails), mine: true })) });
  }
  if (path === 'client/lookup' && req.method === 'GET') {
    const q = new URL(req.url).searchParams, k = phoneKey(q.get('phone')), em = cleanEmail(q.get('email'));
    let r = null; if (k.length >= 7) r = await env.DB.prepare('SELECT uid, name, source, meeting, phones, emails FROM clients WHERE ws = ? AND (pkey = ? OR pkeys LIKE ?)').bind(ws, k, '% ' + k + ' %').first();
    if (!r && em && emailOk(em)) r = await env.DB.prepare('SELECT uid, name, source, meeting, phones, emails FROM clients WHERE ws = ? AND emails LIKE ?').bind(ws, '%"' + em.replace(/[%_"]/g, '') + '"%').first();
    return json(r ? { found: true, name: r.name, source: r.source, meeting: r.meeting, phones: lj(r.phones), emails: lj(r.emails), mine: true, owner: name(r.uid) } : { found: false });
  }
  if (path === 'client' && req.method === 'POST') {
    const b = await req.json().catch(() => ({})), r = await upsertClient(env, actor, { name: b.name, phone: b.phone, email: b.email, meeting: b.meeting, source: b.source, status: b.status, origin: 'direct' }, Date.now(), ws);
    if (r.dup) return json({ err: r.dup.err || 'phoneDup', dup: r.dup }, 409); if (!r.id) return json({ err: 'nameEmpty' }, 400);
    const c = await clientRow(env, r.id); { let ch = false; if (CL_STATUS.includes(b.status) && b.status !== c.status) { c.status = b.status; ch = true; } for (const k of ['source']) if (b[k] && !c[k]) { c[k] = clean(b[k]); ch = true; } if (ch) await saveClient(env, c); }
    return json({ ok: true, id: r.id });
  }
  if (path === 'clients/import' && req.method === 'POST') return importClients(req, env, actor, ws, doc, canDo(actor, 'importClients'));
  if (path === 'tasks' || path.startsWith('task/') || path === 'task') return taskApi(req, env, actor, path, ws, doc, hide, canSeeAll(actor));
  const m = /^client\/(c[A-Za-z0-9]{6,32})(?:\/(call|followup|fudel|transfer|seen|delete|events|wa|merge))?$/.exec(path); if (!m) return json({ err: 'notFound' }, 404);
  const c = await clientRow(env, m[1]); if (!c || (await env.DB.prepare('SELECT ws FROM clients WHERE id = ?').bind(c.id).first())?.ws !== ws) return json({ err: 'clientNotFound' }, 404);
  if (m[2] === 'events' && req.method === 'GET') {
    if (!canSeeAll(actor) && c.uid !== actor.id) return json({ err: 'denied' }, 403);
    const { results } = await env.DB.prepare('SELECT id, uid, created, n, codes, ch, opens, first_open, last_open FROM shares WHERE client_id = ? ORDER BY created').bind(c.id).all();
    return json({ events: JSON.parse(c.events || '[]'), shares: results.map(r => ({ ...r, codes: r.codes.split(',') })) });
  }
  if (req.method !== 'POST') return json({ err: 'notFound' }, 404);
  if (m[2] === 'seen') { if (c.uid === actor.id) { c.seen = 1; await saveClient(env, c); } return json({ ok: true }); }
  if (!canEditClient(actor, c)) return json({ err: 'denied' }, 403);
  const b = await req.json().catch(() => ({}));
  // follow-up log: one entry per contact (call / WhatsApp / e-mail / meeting) with an optional note; `calls` stays the total; an entry can be removed (wrong tap, undo)
  if (m[2] === 'followup') { const ch = FU_CH.includes(b.ch) ? b.ch : null; if (!ch) return json({ err: 'badField' }, 400); c.calls++; addEv(c, actor, 'fu', { ch, text: clean(b.text, 200), n: c.calls }); await saveClient(env, c); return json({ ok: true, calls: c.calls, at: JSON.parse(c.events).at(-1).at }); }
  if (m[2] === 'fudel') { const ev = JSON.parse(c.events || '[]'), i = ev.findIndex(e => e.at === +b.at && (e.t === 'fu' || e.t === 'call')); if (i < 0) return json({ err: 'notFound' }, 404); ev.splice(i, 1); c.events = JSON.stringify(ev); c.calls = Math.max(0, c.calls - 1); await saveClient(env, c); return json({ ok: true, calls: c.calls }); }
  if (m[2] === 'call') { c.calls++; addEv(c, actor, 'call', { n: c.calls }); await saveClient(env, c); return json({ ok: true, calls: c.calls }); }
  if (m[2] === 'wa') { addEv(c, actor, 'wa', { text: clean(b.name, 60) }); await saveClient(env, c); return json({ ok: true }); }
  // merge two records of the same person: everything of `from` (numbers, e-mails, notes, tags, units, quotes, tasks, requests, history) moves into this client, then `from` is deleted
  if (m[2] === 'merge') {
    const o = await clientRow(env, clean(b.from, 40)); if (!o || o.id === c.id || (await env.DB.prepare('SELECT ws FROM clients WHERE id = ?').bind(o.id).first())?.ws !== ws) return json({ err: 'clientNotFound' }, 404);
    if (!canEditClient(actor, o)) return json({ err: 'denied' }, 403);
    c.phones = JSON.stringify([...lj(c.phones), o.phone, ...lj(o.phones)].filter(Boolean)); c.emails = JSON.stringify([...lj(c.emails), o.email, ...lj(o.emails)].filter(Boolean));
    c.pfl = JSON.stringify({ ...JSON.parse(o.pfl || '{}'), ...JSON.parse(c.pfl || '{}') });
    if (!c.name) c.name = o.name; if (!c.source) c.source = o.source; if (!c.meeting) c.meeting = o.meeting; if (!c.unit) c.unit = o.unit;
    if (o.notes && o.notes !== c.notes) c.notes = clean([c.notes, o.notes].filter(Boolean).join('\n'), 2000);
    c.tags = JSON.stringify(cleanTags([...lj(c.tags), ...lj(o.tags)])); c.calls = (c.calls || 0) + (o.calls || 0);
    if (o.follow && (!c.follow || o.follow < c.follow)) c.follow = o.follow;
    const rank = s => s === 'notint' ? -1 : CL_STATUS.indexOf(s); if (rank(o.status) > rank(c.status)) { c.status = o.status; c.lost = o.lost || ''; c.sold_at = o.sold_at || c.sold_at; }
    c.sold_at = c.sold_at ?? o.sold_at ?? null;
    const ev = [...lj(c.events), ...lj(o.events)].sort((x, y) => x.at - y.at); c.events = JSON.stringify(ev.slice(-300)); addEv(c, actor, 'merge', { text: (o.name || o.phone || '').slice(0, 80) });
    await saveClient(env, c); await env.DB.prepare('UPDATE clients SET created = MIN(created, ?) WHERE id = ?').bind(o.created, c.id).run();
    await env.DB.prepare('UPDATE shares SET client_id = ?, cname = ?, cphone = ? WHERE client_id = ?').bind(c.id, c.name, c.phone, o.id).run();
    try { await env.DB.prepare('UPDATE tasks SET cid = ? WHERE cid = ?').bind(c.id, o.id).run(); } catch (e) {}
    await env.DB.prepare('UPDATE inquiries SET client_id = ? WHERE client_id = ?').bind(c.id, o.id).run();
    await env.DB.prepare('DELETE FROM clients WHERE id = ?').bind(o.id).run(); await bumpCs(env, ws);
    return json({ ok: true });
  }
  if (m[2] === 'delete') { if (!canDo(actor, 'deleteClients')) return json({ err: 'denied' }, 403); await env.DB.prepare('DELETE FROM clients WHERE id = ?').bind(c.id).run(); await env.DB.prepare('UPDATE shares SET client_id = NULL WHERE client_id = ?').bind(c.id).run(); await bumpCs(env, ws); return json({ ok: true }); }
  if (m[2] === 'transfer') {
    if (!canDo(actor, 'transferClients')) return json({ err: 'denied' }, 403);
    const to = doc.users.find(u => u.id === b.to && u.active && !hide.has(u.id)); if (!to || to.id === c.uid) return json({ err: 'badField' }, 400);
    addEv(c, actor, 'transfer', { from: name(c.uid), to: to.name }); c.uid = to.id; c.seen = actor.id === to.id ? 1 : 0; await saveClient(env, c);
    if (to.id !== actor.id) try { await notifyUids(env, ws, [to.id], { title: 'iSALES', body: `نُقل إليك العميل: ${c.name || c.phone || '—'}`, tab: 'clients', tag: 'mv:' + c.id }); } catch (e) { console.error('push', e); }
    return json({ ok: true });
  }
  // plain edit
  const was = { status: c.status };
  if ('name' in b) c.name = clean(b.name, 120);
  if ('phone' in b) {
    const p = clean(b.phone, 30); if (p && !phoneOk(p)) return json({ err: 'phoneBad' }, 400);
    if (p) { const d = await env.DB.prepare('SELECT uid, name, id FROM clients WHERE (pkey = ? OR pkeys LIKE ?) AND id <> ? AND ws = ?').bind(phoneKey(p), '% ' + phoneKey(p) + ' %', c.id, ws).first(); if (d) return json({ err: 'phoneDup', dup: { id: d.id, name: d.name, owner: name(d.uid) } }, 409); }
    c.phones = JSON.stringify(lj(c.phones).filter(x => phoneKey(x) !== phoneKey(c.phone))); c.phone = p;
  }
  if ('email' in b) { const e = cleanEmail(b.email); if (e && !emailOk(e)) return json({ err: 'emailBad' }, 400); if (e) { const d = await emailDup(env, ws, c.id, e); if (d) return json({ err: 'emailDup', dup: { id: d.id, name: d.name, owner: name(d.uid) } }, 409); } c.emails = JSON.stringify(lj(c.emails).filter(x => x !== c.email)); c.email = e; }
  if ('phones' in b) { const xs = splitList(b.phones); for (const x of xs) { if (!phoneOk(x)) return json({ err: 'phoneBad' }, 400); const d = await env.DB.prepare('SELECT uid, name, id FROM clients WHERE (pkey = ? OR pkeys LIKE ?) AND id <> ? AND ws = ?').bind(phoneKey(x), '% ' + phoneKey(x) + ' %', c.id, ws).first(); if (d) return json({ err: 'phoneDup', dup: { id: d.id, name: d.name, owner: name(d.uid) } }, 409); } c.phones = JSON.stringify(xs); }
  if ('emails' in b) { const xs = splitList(b.emails).map(x => x.toLowerCase()); if (xs.some(x => !emailOk(x))) return json({ err: 'emailBad' }, 400); for (const x of xs) { const d = await emailDup(env, ws, c.id, x); if (d) return json({ err: 'emailDup', dup: { id: d.id, name: d.name, owner: name(d.uid) } }, 409); } c.emails = JSON.stringify(xs); }
  if ('source' in b) c.source = clean(b.source, 40);
  if ('meeting' in b && MEETS.includes(b.meeting) && b.meeting !== c.meeting) { c.meeting = b.meeting; addEv(c, actor, 'meet', { to: b.meeting }); }
  if ('notes' in b && clean(b.notes, 2000) !== c.notes) { c.notes = clean(b.notes, 2000); addEv(c, actor, 'note', { text: c.notes.slice(0, 120) }); }
  if ('follow' in b) { const f = b.follow == null ? null : +b.follow; if (f !== c.follow) { c.follow = f > 0 ? f : null; addEv(c, actor, 'follow', { at2: c.follow }); } }
  if ('unit' in b) { const u = clean(b.unit, 20); if (u && !doc.units[u]) return json({ err: 'badField' }, 400); if (u !== c.unit) { c.unit = u; if (u) addEv(c, actor, 'unit', { code: u }); } }
  if ('pfl' in b && b.pfl && typeof b.pfl === 'object') { const cur = JSON.parse(c.pfl || '{}'); for (const [k, v] of Object.entries(b.pfl)) if (/^\d{6,15}$/.test(k) && [0, 1, 2, 3].includes(+v)) cur[k] = +v; c.pfl = JSON.stringify(Object.fromEntries(Object.entries(cur).slice(-40))); } // per-number flags: 1 = phone calls, 2 = WhatsApp (missing = both)
  if ('tags' in b) { const t = cleanTags(b.tags); if (JSON.stringify(t) !== c.tags) { c.tags = JSON.stringify(t); addEv(c, actor, 'tags', { text: t.join('، ').slice(0, 120) }); } }
  if ('status' in b) { if (!CL_STATUS.includes(b.status)) return json({ err: 'badStatus' }, 400);
    if (b.status === 'notint' && c.status !== 'notint' && !LOST.includes(b.lost)) return json({ err: 'lostReason' }, 400); // a lost client always carries the reason
    if (b.status !== c.status) { addEv(c, actor, 'status', { from: c.status, to: b.status, ...(b.status === 'notint' ? { reason: b.lost, text: clean(b.lostText, 200) } : {}) }); c.status = b.status; c.lost = b.status === 'notint' ? b.lost : ''; c.sold_at = b.status === 'sold' ? Date.now() : null; } }
  else if ('lost' in b && c.status === 'notint' && LOST.includes(b.lost) && b.lost !== c.lost) { addEv(c, actor, 'status', { from: 'notint', to: 'notint', reason: b.lost, text: clean(b.lostText, 200) }); c.lost = b.lost; }
  await saveClient(env, c); await env.DB.prepare('UPDATE shares SET cname = ?, cphone = ? WHERE client_id = ?').bind(c.name, c.phone, c.id).run();
  return json({ ok: true, was });
}


/* ---------- workspaces: the super admin's REAL data ('r') and the TEST data ('t') that demo accounts play with ----------
   Test data is rebuilt from the real document at the top of every hour (cron) and whenever the super admin asks.
   The real document is the reference: whatever the super admin changes becomes what the test side is reset to. */
const TEST_PW = { tadmin: 'admin' }; // public demo logins given to people who try the tools
const FULL_PERMS = { statuses: ['available', 'reserved', 'sold'], editArea: true, editPrice: true, managePlans: true, customPlan: true, viewClients: true, managePhases: true, maxDiscountPct: 100 };
let ensured = false;
/** One-time (idempotent) set-up: mark the super admin, move the old "employee" account to the test side, create the test document. */
async function ensureWorkspaces(env) {
  if (ensured) return;
  const real = await getKV(env, 'isales'); if (!real) return; // server not set up yet
  const doc = real.doc;
  if (!await getKV(env, 'test_tpl')) {
    // one public demo account only (the admin): the demo employee accounts were removed
    const tpl = { lastReset: 0, pw: { tadmin: await hashPw(TEST_PW.tadmin) },
      users: [{ id: 'tadmin', username: 'admin', name: 'Admin', email: '', role: 'admin', active: true, mustChange: false, perms: { ...FULL_PERMS } }], removed: ['temployee', 'tsales'] };
    await putKV(env, 'test_tpl', tpl, 0);
  }
  { // an existing demo template loses the demo employee accounts (they never come back)
    const tr = await getKV(env, 'test_tpl'), drop = ['temployee', 'tsales'];
    if (tr && tr.doc.users.some(u => drop.includes(u.id))) {
      tr.doc.users = tr.doc.users.filter(u => !drop.includes(u.id)); for (const id of drop) delete tr.doc.pw[id];
      tr.doc.removed = [...new Set([...(tr.doc.removed || []), ...drop])];
      if (await putKV(env, 'test_tpl', tr.doc, tr.rev) != null) await resetTest(env);
    }
  }
  { // the demo admin is an ordinary general manager: it must never carry the name of the company's system admin
    const tn = await getKV(env, 'test_tpl'), bad = tn && tn.doc.users.filter(u => /مدير النظام|system admin/i.test(u.name || ''));
    if (bad && bad.length) { for (const u of bad) u.name = 'المدير العام'; if (await putKV(env, 'test_tpl', tn.doc, tn.rev) != null) await resetTest(env); }
  }
  if (!doc.users.some(u => u.superAdmin)) {
    await env.DB.prepare('INSERT OR REPLACE INTO kv (k, v, rev) VALUES (?, ?, 0)').bind('backup_before_superadmin', JSON.stringify(doc)).run(); // safety copy of the real document
    const adm = doc.users.filter(u => u.role === 'admin' && u.active), sup = adm.find(u => u.email) || adm[0]; if (!sup) return;
    sup.superAdmin = true;
    const gone = doc.users.filter(u => u.username === 'employee' && u.role === 'rep'); doc.users = doc.users.filter(u => !gone.includes(u));
    if (await putKV(env, 'isales', doc, real.rev) == null) return; // someone saved meanwhile: try again on the next request
    for (const u of gone) await env.DB.prepare('DELETE FROM creds WHERE uid = ?').bind(u.id).run();
  }
  if (!await getKV(env, 'isales_t')) await resetTest(env);
  // A new deploy (new build id) refreshes the demo copy right away, so it never waits for the next hourly reset to show the newest data shape.
  // Only the TEST side is rebuilt (real data is only read). Each app (iCATALOG / iSALES) has its own build id; every id seen is remembered.
  try {
    const vr = await env.ASSETS.fetch(new Request('https://assets.local/version.json')), build = vr.ok ? (await vr.json()).v : '';
    const t = build && await getKV(env, 'test_tpl');
    if (t && !(t.doc.builds || []).includes(build)) await resetTest(env, build);
  } catch (e) { console.error('deploy reset', e); }
  ensured = true;
}
/** Rebuild the test document from the real one (reference) and restore the test accounts, passwords, quotes and clients. */
async function resetTest(env, build) {
  const real = await getKV(env, 'isales'), tplR = await getKV(env, 'test_tpl'); if (!real || !tplR) return false;
  const tpl = tplR.doc, d = JSON.parse(JSON.stringify(real.doc)), old = await getKV(env, 'isales_t');
  // The test side is a full copy of the real data (units, plans, activity log, quotes, clients). The super admin's own work is shown as the demo admin's;
  // the real employees stay as names only (no usable login: their user names are replaced).
  const SUP = (real.doc.users.find(u => u.superAdmin) || {}).id, adminName = (tpl.users.find(u => u.id === 'tadmin') || {}).name || 'Admin', who = id => id === SUP ? 'tadmin' : id;
  const staff = real.doc.users.filter(u => !u.superAdmin).map(u => { const c = JSON.parse(JSON.stringify(u)); delete c.password; delete c.oldPassword; return { ...c, username: 'x_' + u.id, email: '', mustChange: false }; });
  d.users = [...tpl.users.map(u => ({ ...JSON.parse(JSON.stringify(u)), createdAt: Date.now() })), ...staff];
  const fix = a => ({ ...a, by: who(a.by), byName: a.by === SUP ? adminName : a.byName });
  d.audit = (real.doc.audit || []).map(fix); d.discounts = (real.doc.discounts || []).map(x => x.by ? { ...x, by: who(x.by) } : x);
  d.conflicts = (real.doc.conflicts || []).map(c => ({ ...c, by: who(c.by), byName: c.by === SUP ? adminName : c.byName })); d.resets = {}; d.pendingEmail = {}; delete d.ws;
  const rev = (old?.rev || 0) + 1;
  await env.DB.prepare('INSERT OR REPLACE INTO kv (k, v, rev) VALUES (?, ?, ?)').bind('isales_t', JSON.stringify(d), rev).run();
  const realIds = new Set(real.doc.users.map(u => u.id));
  for (const u of old?.doc.users || []) if (!tpl.users.some(x => x.id === u.id) && !realIds.has(u.id)) await env.DB.prepare('DELETE FROM creds WHERE uid = ?').bind(u.id).run();
  for (const u of tpl.users) await env.DB.prepare('INSERT OR REPLACE INTO creds (uid, hash, salt) VALUES (?, ?, ?)').bind(u.id, tpl.pw[u.id].hash, tpl.pw[u.id].salt).run();
  await env.DB.batch([env.DB.prepare("DELETE FROM shares WHERE ws = 't'"), env.DB.prepare("DELETE FROM clients WHERE ws = 't'"),
    env.DB.prepare("INSERT INTO clients (id, uid, name, phone, pkey, email, meeting, source, status, follow, notes, calls, unit, events, created, updated, sold_at, seen, ws, phones, emails, pkeys, tags, lost, pfl) SELECT 'cT' || id, CASE uid WHEN ?1 THEN 'tadmin' ELSE uid END, name, phone, pkey, email, meeting, source, status, follow, notes, calls, unit, replace(events, '\"by\":\"' || ?1 || '\"', '\"by\":\"tadmin\"'), created, updated, sold_at, seen, 't', phones, emails, pkeys, tags, lost, pfl FROM clients WHERE ws = 'r'").bind(SUP || ''),
    env.DB.prepare("INSERT INTO shares (id, created, expires, uid, n, codes, ch, opens, first_open, last_open, data, client_id, cname, cphone, ws) SELECT 'x' || id, created, expires, CASE uid WHEN ?1 THEN 'tadmin' ELSE uid END, n, codes, ch, opens, first_open, last_open, data, CASE WHEN client_id IS NULL OR client_id = '' THEN client_id ELSE 'cT' || client_id END, cname, cphone, 't' FROM shares WHERE ws = 'r'").bind(SUP || '')]);
  docCache.t = { rev: -1, doc: null };
  { const c = await env.DB.prepare("SELECT (SELECT COUNT(*) FROM shares WHERE ws = 't') + (SELECT COUNT(*) FROM clients WHERE ws = 't') n").first(); tpl.copied = c?.n || 0; }
  if (build) tpl.builds = [...(tpl.builds || []).filter(b => b !== build), build].slice(-8);
  tpl.lastReset = Date.now(); tpl.lastRev = rev; await putKV(env, 'test_tpl', tpl, tplR.rev);
  return true;
}

/* ---------- usage statistics (super admin only) ---------- */
const SRC_MAP = { wa: 'whatsapp', whatsapp: 'whatsapp', 'whatsapp.com': 'whatsapp', fb: 'facebook', facebook: 'facebook', ig: 'instagram', instagram: 'instagram', tiktok: 'tiktok', linkedin: 'linkedin', twitter: 'twitter', x: 'twitter', telegram: 'telegram', youtube: 'youtube', snapchat: 'snapchat', email: 'email', mail: 'email', google: 'search', bing: 'search', sms: 'sms' };
const REF_RULES = [[/(^|\.)(google|bing|yahoo|duckduckgo|yandex|baidu|ecosia)\./, 'search'], [/(^|\.)(facebook|fb)\.com$|^l\.facebook|^lm\.facebook/, 'facebook'], [/instagram\.com$|^l\.instagram/, 'instagram'], [/(^|\.)(t\.co|twitter\.com|x\.com)$/, 'twitter'], [/linkedin\.com$|^lnkd\.in$/, 'linkedin'], [/tiktok\.com$/, 'tiktok'], [/youtube\.com$|^youtu\.be$/, 'youtube'], [/(^|\.)(wa\.me|whatsapp\.com)$/, 'whatsapp'], [/(^|\.)(t\.me|telegram\.org)$/, 'telegram'], [/snapchat\.com$/, 'snapchat'], [/mail\.google\.com$|outlook\.|mail\.yahoo/, 'email'], [/\.workers\.dev$/, 'tool']];
function classifySource(param, ref, ownHost) {
  const p = String(param || '').toLowerCase().replace(/[^a-z0-9.]/g, '').slice(0, 20); if (p) return SRC_MAP[p] || 'other:' + p;
  let host = ''; try { host = new URL(ref).hostname.toLowerCase(); } catch (e) {} if (!host) return 'direct';
  if (host === ownHost) return 'internal';
  for (const [re, name] of REF_RULES) if (re.test(host)) return name;
  return 'other:' + host.slice(0, 40);
}
const deviceOf = ua => /iPad|Tablet|Android(?!.*Mobile)/i.test(ua) ? 'tablet' : /Mobi|iPhone|Android/i.test(ua) ? 'mobile' : 'desktop';
const logEvent = (env, req, tool, kind, extra = {}) => env.DB.prepare('INSERT INTO events (ts, tool, kind, ws, vid, src, country, city, dev, uid, lang) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
  .bind(Date.now(), tool, kind, extra.ws || 'r', extra.vid || null, extra.src || null, req.cf?.country || null, (req.cf?.city || '').slice(0, 40) || null, deviceOf(req.headers.get('User-Agent') || ''), extra.uid || null, extra.lang || null).run();
/** Public beacon from both tools: { tool: 'c'|'s', kind: 'visit'|'install'|'app', vid, ref, src, lang } */
async function beacon(req, env) {
  const b = await req.json().catch(() => null);
  if (!b || !['c', 's'].includes(b.tool) || !['visit', 'install', 'app'].includes(b.kind) || !/^[A-Za-z0-9_-]{8,40}$/.test(b.vid || '')) return json({ ok: false }, 400);
  const dup = await env.DB.prepare('SELECT 1 FROM events WHERE vid = ? AND tool = ? AND kind = ? AND ts > ?').bind(b.vid, b.tool, b.kind, Date.now() - (b.kind === 'install' ? 864e5 : 25 * 60000)).first();
  if (!dup) { await logEvent(env, req, b.tool, b.kind, { vid: b.vid, src: b.kind === 'visit' ? classifySource(b.src, b.ref, new URL(req.url).hostname) : null, lang: b.lang === 'en' ? 'en' : 'ar' });
    if (Math.random() < 0.02) await env.DB.prepare('DELETE FROM events WHERE ts < ?').bind(Date.now() - 400 * 864e5).run(); }
  return json({ ok: true });
}
async function statsApi(env, days) {
  days = [7, 30, 90, 365, 3650].includes(days) ? days : 3650;
  const from = Date.now() - days * 864e5, one = async (sql, ...a) => (await env.DB.prepare(sql).bind(...a).all()).results;
  const [tot, daily, src, geo, dev, news, logins, lang] = await Promise.all([
    one("SELECT tool, kind, COUNT(*) n, COUNT(DISTINCT vid) u FROM events WHERE ts >= ? AND kind IN ('visit','install','app') GROUP BY tool, kind", from),
    one("SELECT strftime('%Y-%m-%d', ts / 1000, 'unixepoch') d, tool, COUNT(*) n FROM events WHERE ts >= ? AND kind = 'visit' GROUP BY d, tool ORDER BY d", from),
    one("SELECT tool, src, COUNT(*) n FROM events WHERE ts >= ? AND kind = 'visit' GROUP BY tool, src", from),
    one("SELECT country, city, COUNT(*) n FROM events WHERE ts >= ? AND kind = 'visit' GROUP BY country, city ORDER BY n DESC LIMIT 60", from),
    one("SELECT dev, COUNT(*) n FROM events WHERE ts >= ? AND kind = 'visit' GROUP BY dev", from),
    one("SELECT COUNT(*) n FROM (SELECT vid, MIN(ts) m FROM events WHERE kind = 'visit' AND vid IS NOT NULL GROUP BY vid) WHERE m >= ?", from),
    one("SELECT ws, COUNT(*) n, COUNT(DISTINCT uid) u FROM events WHERE ts >= ? AND kind = 'login' GROUP BY ws", from),
    one("SELECT lang, COUNT(*) n FROM events WHERE ts >= ? AND kind = 'visit' GROUP BY lang", from),
  ]);
  const real = await one("SELECT COUNT(*) sent, COALESCE(SUM(CASE WHEN opens > 0 THEN 1 ELSE 0 END), 0) opened, COALESCE(SUM(opens), 0) opens FROM shares WHERE ws = 'r' AND created >= ?", from);
  const clients = await one("SELECT COUNT(*) n FROM clients WHERE ws = 'r' AND created >= ?", from);
  const allUniq = await one("SELECT tool, COUNT(DISTINCT vid) u FROM events WHERE kind = 'visit' GROUP BY tool");
  return { days, tot, daily, src, geo, dev, newVisitors: news[0]?.n || 0, logins, lang, quotes: real[0], clients: clients[0]?.n || 0, allUniq, since: (await one('SELECT MIN(ts) t FROM events'))[0]?.t || null };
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

  // Emergency recovery of the super admin's login: needs the secret ADMIN_PASSWORD key (same as /setup.html). Only ever touches the super admin (no user name is taken from the request).
  if (path === 'recover' && req.method === 'POST') {
    const { key, password } = await req.json().catch(() => ({}));
    const real = await getKV(env, 'isales'); if (!real) return json({ err: 'notSeeded' }, 503);
    if (!env.ADMIN_PASSWORD || typeof key !== 'string' || key.length !== env.ADMIN_PASSWORD.length) return json({ err: 'unauthorized' }, 401);
    let d = 0; for (let i = 0; i < key.length; i++) d |= key.charCodeAt(i) ^ env.ADMIN_PASSWORD.charCodeAt(i);
    if (d !== 0) return json({ err: 'unauthorized' }, 401);
    if (typeof password !== 'string' || password.length < 4) return json({ err: 'pwShort' }, 400);
    const sup = real.doc.users.find(u => u.superAdmin); if (!sup) return json({ err: 'noSuper' }, 404);
    await setPw(env, sup.id, password);
    if (!sup.active || sup.mustChange) { sup.active = true; sup.mustChange = false; await putKV(env, 'isales', real.doc, real.rev); }
    return json({ ok: true, username: sup.username });
  }

  { const m = /^s\/([A-Za-z0-9_-]{6,32})$/.exec(path); if (m && req.method === 'GET') return shareGet(req, env, m[1]); }

  if (path === 'login' && req.method === 'POST') {
    const { id, password } = await req.json();
    if (!await getKV(env, 'isales')) return json({ err: 'notSeeded' }, 503);
    const k = String(id || '').trim().toLowerCase();
    // the TEST workspace is tried first, so the public demo logins can never open a real account that happens to share a username; then the real workspace
    for (const w of ['t', 'r']) {
      const cur = await getKV(env, KEYS[w]); if (!cur) continue;
      const u = cur.doc.users.find(x => x.username === k || (x.email && x.email.toLowerCase() === k));
      if (!u || !(await checkPw(env, u.id, password))) continue;
      if (!u.active) return json({ err: 'disabled' }, 403);
      try { await logEvent(env, req, 's', 'login', { ws: w, uid: u.id }); } catch (e) {}
      return json({ token: await makeToken(env, u.id, w), userId: u.id, rev: cur.rev, doc: publicDoc(cur.doc, cur.rev, w, u) });
    }
    return json({ err: 'badLogin' }, 401);
  }
  if (path === 'ev' && req.method === 'POST') return beacon(req, env);
  if (path === 'inquiry' && req.method === 'POST') return inquiryCreate(req, env);

  const tk = await readToken(env, req); if (!tk) return json({ err: 'auth' }, 401);
  const ws = tk.ws, key = KEYS[ws];
  // the 30 s poll only needs the revision: the parsed document is kept per isolate and refreshed when its revision changes (1 row read, no JSON.parse)
  const cur = (req.method === 'GET' && path === 'doc') ? await liveDoc(env, ws) : await getKV(env, key); if (!cur) return json({ err: 'notSeeded' }, 503);
  normDoc(cur.doc);
  const actor = cur.doc.users.find(u => u.id === tk.uid);
  if (!actor || !actor.active) return json({ err: 'auth' }, 401);
  const isSuper = ws === 'r' && actor.superAdmin === true;

  // ---- super admin only: usage statistics and the test accounts
  if (path === 'stats' && req.method === 'GET') { if (!isSuper) return json({ err: 'denied' }, 403); return json(await statsApi(env, +new URL(req.url).searchParams.get('days'))); }
  if (path === 'test' && req.method === 'GET') {
    if (!isSuper) return json({ err: 'denied' }, 403); const t = await getKV(env, 'test_tpl'); const now = Date.now();
    return json({ users: t?.doc.users.map(u => ({ id: u.id, username: u.username, name: u.name, role: u.role })) || [], lastReset: t?.doc.lastReset || 0, next: Math.ceil((now + 1) / 36e5) * 36e5 });
  }
  if (path === 'test/del' && req.method === 'POST') {
    if (!isSuper) return json({ err: 'denied' }, 403); const { uid } = await req.json().catch(() => ({})); const t = await getKV(env, 'test_tpl'); const u = t?.doc.users.find(x => x.id === uid);
    if (!u) return json({ err: 'nf' }, 404); if (u.role === 'admin' && t.doc.users.filter(x => x.role === 'admin').length < 2) return json({ err: 'lastAdmin' }, 400);
    t.doc.users = t.doc.users.filter(x => x.id !== uid); delete t.doc.pw[uid]; (t.doc.removed ||= []).push(uid);
    if (await putKV(env, 'test_tpl', t.doc, t.rev) == null) return json({ err: 'stale' }, 409); await env.DB.prepare('DELETE FROM creds WHERE uid = ?').bind(uid).run(); await resetTest(env); return json({ ok: true });
  }
  if (path === 'test/reset' && req.method === 'POST') { if (!isSuper) return json({ err: 'denied' }, 403); await resetTest(env); return json({ ok: true }); }
  if (path === 'test/pw' && req.method === 'POST') {
    if (!isSuper) return json({ err: 'denied' }, 403); const { uid, password } = await req.json().catch(() => ({}));
    const t = await getKV(env, 'test_tpl'); if (!t || !t.doc.pw[uid] || typeof password !== 'string' || password.length < 4) return json({ err: 'pwShort' }, 400);
    t.doc.pw[uid] = await hashPw(password); if (await putKV(env, 'test_tpl', t.doc, t.rev) == null) return json({ err: 'stale' }, 409);
    await env.DB.prepare('INSERT OR REPLACE INTO creds (uid, hash, salt) VALUES (?, ?, ?)').bind(uid, t.doc.pw[uid].hash, t.doc.pw[uid].salt).run(); return json({ ok: true });
  }

  if (path.startsWith('push/')) return pushApi(req, env, actor, path, ws);
  if (path === 'img' && req.method === 'POST') return imageUpload(req, env, actor, ws, cur);
  if (path === 'doc' && req.method === 'GET') {
    const q = new URL(req.url).searchParams, since = +q.get('rev') || 0;
    // `cs` = tiny fingerprint of clients + quotes, so devices re-download those lists only when something really changed
    let cs; if (q.has('c')) cs = await csFingerprint(env, ws);
    return since === cur.rev ? json({ unchanged: true, rev: cur.rev, cs }) : json({ rev: cur.rev, doc: publicDoc(cur.doc, cur.rev, ws, actor), cs });
  }
  if (path === 'doc' && req.method === 'PUT') {
    const { baseRev, doc } = await req.json();
    if (baseRev !== cur.rev) return json({ err: 'stale', rev: cur.rev, doc: publicDoc(cur.doc, cur.rev, ws, actor) }, 409);
    // the super admin account can never be removed, demoted or created by anyone else (he may edit his own entry)
    if (Array.isArray(doc?.users)) {
      const sup = cur.doc.users.filter(u => u.superAdmin), supIds = new Set(sup.map(u => u.id)), inc = new Map(doc.users.map(u => [u.id, u]));
      doc.users = doc.users.filter(u => !supIds.has(u.id)).map(u => { delete u.superAdmin; return u; });
      for (const o of sup) { const mine = actor.id === o.id ? inc.get(o.id) : null; doc.users.push(mine ? { ...mine, superAdmin: true, role: 'admin', active: true } : o); }
    }
    // the system admin's own entries (activity log, conflicts, discounts) were never sent to this user: keep them as stored
    if (!isSuper && Array.isArray(doc?.users)) { const hide = hiddenIds(cur.doc, actor, ws);
      if (hide.size) { doc.audit = [...(doc.audit || []), ...(cur.doc.audit || []).filter(a => hide.has(a.by))].sort((a, b) => atMs(b) - atMs(a)); doc.conflicts = [...(doc.conflicts || []), ...(cur.doc.conflicts || []).filter(c => hide.has(c.by))]; doc.discounts = [...(doc.discounts || []), ...(cur.doc.discounts || []).filter(x => hide.has(x.by))]; } }
    // a non-admin's copy of the activity log may be partial (colleagues' entries hidden): keep the stored log and add only his own new entries
    if (actor.role !== 'admin' && Array.isArray(doc?.users)) { const have = new Set((cur.doc.audit || []).map(a => a.id)), cut = Date.now() - 365 * 864e5; doc.audit = [...(doc.audit || []).filter(a => a && !have.has(a.id) && (a.by === actor.id || a.by == null)), ...(cur.doc.audit || [])].filter(a => atMs(a) >= cut).slice(0, 1000); }
    if (Array.isArray(doc?.users) && !Array.isArray(doc.titles)) doc.titles = cur.doc.titles || []; // an older app does not know job titles
    const bad = await authorize(env, actor, cur.doc, doc); if (bad) return json({ err: bad }, 403);
    const next = await persist(env, actor, cur.doc, doc, cur.rev, key);
    if (next == null) { const c2 = await getKV(env, key); return json({ err: 'stale', rev: c2.rev, doc: publicDoc(c2.doc, c2.rev, ws, actor) }, 409); }
    const now = await getKV(env, key);
    try { await syncClientsWithUnits(env, cur.doc, doc, ws); } catch (e) { console.error('client sync', e); }
    // the super admin changed the reference: if nobody touched the test copy since its last reset, update it right away (otherwise at the top of the next hour)
    if (isSuper) { try { const t = await getKV(env, 'test_tpl'), tv = await getKV(env, 'isales_t'), used = await env.DB.prepare("SELECT (SELECT COUNT(*) FROM shares WHERE ws = 't') + (SELECT COUNT(*) FROM clients WHERE ws = 't') n").first();
      if (t && tv && t.doc.lastRev === tv.rev && used.n === (t.doc.copied || 0)) await resetTest(env); } catch (e) { console.error('auto reset', e); } }
    return json({ ok: true, rev: next, doc: publicDoc(now.doc, next, ws, actor) });
  }
  if (path === 'share' && req.method === 'POST') return shareCreate(req, env, actor, cur, ws);
  if (path === 'shares' && req.method === 'GET') return shareList(env, actor, ws, +new URL(req.url).searchParams.get('since') || 0, hiddenIds(cur.doc, actor, ws));
  if (path === 'clients' || path === 'clients/import' || path === 'client' || path.startsWith('client/') || path === 'tasks' || path === 'task' || path.startsWith('task/')) return clientApi(req, env, actor, path, ws);
  if (path === 'inquiries' || path === 'inquiries/settings' || path.startsWith('inquiry/')) return inquiryApi(req, env, actor, path, ws, cur.doc);
  { const m = /^share\/([A-Za-z0-9_-]{6,32})\/client$/.exec(path);
    if (m && req.method === 'POST') {
      // fix the name / phone of a quote that is not linked to a client record (e.g. the number belonged to another employee when it was sent)
      const sh = await env.DB.prepare('SELECT id, uid, client_id, ws FROM shares WHERE id = ?').bind(m[1]).first();
      if (!sh || sh.ws !== ws) return json({ err: 'notFound' }, 404); if (actor.role === 'rep' && sh.uid !== actor.id) return json({ err: 'denied' }, 403);
      const b = await req.json().catch(() => ({})), nm = clean(b.name, 120), ph = clean(b.phone, 30);
      if (ph && !phoneOk(ph)) return json({ err: 'phoneBad' }, 400);
      if (ph) { const d = await env.DB.prepare('SELECT uid, name, id FROM clients WHERE pkey = ? AND ws = ?').bind(phoneKey(ph), ws).first(); if (d && d.id !== sh.client_id && d.uid !== sh.uid) return json({ err: 'phoneDup', dup: { name: d.name, owner: (cur.doc.users.find(u => u.id === d.uid) || {}).name || '' } }, 409); }
      await env.DB.prepare('UPDATE shares SET cname = ?, cphone = ? WHERE id = ?').bind(nm, ph, sh.id).run(); await bumpCs(env, ws); return json({ ok: true }); } }
  { const m = /^share\/([A-Za-z0-9_-]{6,32})\/ch$/.exec(path);
    if (m && req.method === 'POST') { const { ch } = await req.json().catch(() => ({})); if (!['wa', 'mail', 'other', 'copy'].includes(ch)) return json({ err: 'bad' }, 400);
      await env.DB.prepare('UPDATE shares SET ch = ? WHERE id = ? AND uid = ?').bind(ch, m[1], actor.id).run(); return json({ ok: true }); } }
  return json({ err: 'notFound' }, 404);
}


/* The shared dashboard (iSALES) is the single source of truth: iCATALOG data is derived from it. */
const FLOOR_AR = { G: 'ارضي', '1': 'اول علوي', '2': 'ثاني علوي', '3': 'ثالث علوي' };
const LOC_AR = { front: 'خارجي', back: 'داخلي' };
const ACT_AR = { shop: 'محل', restaurant: 'مطعم', office: 'مكتب', clothes: 'ملابس', homeware: 'ادوات منزلية', electronics: 'ادوات كهربائية', mobiles: 'موبايلات' };
function fromDashboard(base, sales, ws = 'r') {
  const P = sales.doc.project, locs = P.locations || [];
  const floorAr = c => FLOOR_AR[c] || (P.floors || []).find(f => f.code === c)?.name?.ar || c; // G and 1 keep the names the catalog already uses; floors added in the dashboard use their own name
  const posOf = u => { const l = locs.find(x => x.id === u.loc); return `${floorAr(u.floor)} / ${LOC_AR[u.loc] || (l && l.ar) || u.loc}`; };
  // ALL plans (cash + installments) with everything the catalog needs to price them exactly like iSALES.
  const plans = P.plans.map(p => ({
    id: p.id, kind: p.kind === 'cash' ? 'cash' : 'installment',
    name: (p.name && (p.name.ar || (typeof p.name === 'string' && p.name))) || (p.kind === 'cash' ? 'كاش' : `خطة ${p.years} سنوات`),
    years: p.years || 0, down: p.kind === 'cash' ? 100 : (p.down || 0), freq: p.freq || 'monthly', payments: p.payments || [],
  }));
  const positions = [], prices = {}, units = {}, cats = new Set(base.categories || []);
  for (const [code, u] of Object.entries(sales.doc.units)) {
    const position = posOf(u), old = (base.units || {})[code] || {};
    if (!positions.includes(position)) positions.push(position);
    const categories = (u.acts || []).map(a => ACT_AR[a] || a); categories.forEach(c => cats.add(c));
    units[code] = { ...old, code, area: u.area, dims: Array.isArray(u.dims) && u.dims[0] > 0 && u.dims[1] > 0 ? u.dims : undefined, position, status: STATUS_AR[effSt(P, u)] || old.status, categories: categories.length ? categories : (old.categories || []) };
    prices[position] ||= {};
    for (const p of plans) { const v = +P.ppm?.[`${u.floor}|${u.loc}|${p.id}`]; if (v > 0) prices[position][p.id] = v; }
  }
  // what the mall + location pages of iCATALOG show (features, places, map): the same project data as iSALES
  const LM_AR = { mosque: 'مسجد الرحمن', school: 'مدرسة التميز', metro: 'محطة المترو', hospital: 'مستشفى السلام', club: 'نادي الشمس' };
  const project = { name: P.name, mapImage: P.mapImage || null, mapPin: P.mapPin || { x: 50, y: 50 }, landmarks: (P.landmarks || []).map(l => l.name ? l : { ...l, name: { ar: LM_AR[l.id] || l.id } }),
    highlights: (P.highlights || []).map(x => x.id === 'units' && !x.manual ? { ...x, n: Object.keys(sales.doc.units).length } : x) };
  return { ...base, project, units, plans, positions, prices, maintenance: P.maintenance || { on: false }, frequencies: P.frequencies || { monthly: 12, quarterly: 4, semi: 2, yearly: 1 }, defaultPlanId: P.defaultPlanId || null, fromDashboard: true, categories: [...cats], _savedAt: `${base._savedAt || ''}|${ws === 't' ? 't' : 's'}${sales.rev}.p1` };
}

/* ---------- iCATALOG API (same contract as the old Netlify function) ---------- */
let icCache = { key: '', body: '', etag: '' };
async function icatalogGet(req, env) {
  // Same answer for every visitor until the data changes: look only at the revisions (3 rows), rebuild only when one moved, and answer 304 when the page already has this version.
  const { results: rv } = await env.DB.prepare("SELECT k, rev FROM kv WHERE k IN ('icatalog', 'isales')").all();
  const rev = Object.fromEntries(rv.map(r => [r.k, r.rev])), key = `${rev.icatalog ?? 'x'}|${rev.isales ?? 'x'}`;
  if (icCache.key !== key) {
    let base = (await getKV(env, 'icatalog'))?.doc;
    if (!base) { const r = await env.ASSETS.fetch(new URL('/data.json', req.url)); if (!r.ok) return json({ error: 'No data found' }, 404); base = await r.json(); }
    // the public catalog always reads the company's REAL dashboard data (same document iSALES uses); the test workspace (demo accounts) is separate and never shown here
    const sales = await getKV(env, 'isales');
    if (sales) base = fromDashboard(base, sales, 'r');
    icCache = { key, body: JSON.stringify(base), etag: '"' + key + '"' };
  }
  const h = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'ETag': icCache.etag };
  if (req.headers.get('If-None-Match') === icCache.etag) return new Response(null, { status: 304, headers: h });
  return new Response(icCache.body, { status: 200, headers: h });
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    { const im = /^\/img\/([A-Za-z0-9_-]{8,40})$/.exec(url.pathname); if (im && req.method === 'GET') { try { await init(env); return await imageGet(req, env, ctx, im[1]); } catch (e) { console.error(e); return json({ error: 'server' }, 500); } } }
    if (url.pathname === '/') return env.ASSETS.fetch(new Request(new URL('/index.html', url), req)); // html_handling is off so .html pages keep their names (the catalog's page navigation relies on them)
    const sm = /^\/s\/([A-Za-z0-9_-]{6,32})$/.exec(url.pathname);
    if (sm && req.method === 'GET') { try { await init(env); } catch (e) {} return sharePage(req, env, sm[1]); }
    if (url.pathname === '/api/version') { // newest build id of THIS app (written by scripts/build.mjs); apps poll it to auto-update. Not touched by service workers.
      const r = await env.ASSETS.fetch(new Request(new URL('/version.json', url), { method: 'GET' }));
      return new Response(r.ok ? await r.text() : '{}', { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    }
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try {
      await init(env); await ensureWorkspaces(env); await migrateImages(env);
      const p = url.pathname;
      if (p === '/api/data') return req.method === 'GET' ? icatalogGet(req, env) : json({ error: 'Edit data from the iSALES dashboard' }, 405);
      if (p.startsWith('/api/isales/')) return await isalesApi(req, env, p.slice('/api/isales/'.length));
      return json({ error: 'notFound' }, 404);
    } catch (e) { console.error(e); return json({ error: 'server' }, 500); }
  },
  /** Cron trigger (UTC hours 01, 05, 06, 10, 11, set in wrangler.isales.jsonc): overdue reminders at 08:00 / 13:00 Cairo time, and once a day (01:00 UTC) the test data reset to the super admin's reference data. */
  async scheduled(event, env) {
    await init(env);
    const at = event.scheduledTime || Date.now(), hour = new Date(at).getUTCHours(), local = cairoHour(at);
    if (PUSH_HOURS.includes(local)) try { await pushCron(env, local); } catch (e) { console.error('push cron', e); } // 08:00 and 13:00 Cairo time: new overdue follow-ups / tasks -> notifications
    if (hour !== 1) return; // the rest runs once a day
    await ensureWorkspaces(env); await resetTest(env);
    try { await gcImages(env); } catch (e) { console.error('image gc', e); }
    await env.DB.prepare('DELETE FROM events WHERE ts < ?').bind(Date.now() - 400 * 864e5).run();
  },
};
