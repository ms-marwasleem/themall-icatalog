// Server sync (Cloudflare). Works only when the app is served together with the /api/isales Worker; on plain static hosting it stays local-only.
// - sign-in is checked by the server (passwords never reach the device); after the first online sign-in everything works offline
// - every local change is sent to the server (queued while offline); other devices' changes arrive every few seconds
// - if two people changed the same thing, the first change wins and the second goes to the conflicts list (manager / admin decides)
import { db, mode, commitHooks, exportDoc, applyRemote, normDoc } from './data/db.js';

const API = '/api/isales';
const K = { token: 'isales.token', rev: 'isales.srvRev', base: 'isales.srvBase', server: 'isales.server' };
const ls = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
/* key order must not matter: the server re-serialises documents with their keys in another order */
const canon = v => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon(v[k])])) : v;
const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
const clone = o => JSON.parse(JSON.stringify(o));
const listeners = new Set();
export const onSyncStatus = fn => (listeners.add(fn), () => listeners.delete(fn));
export const syncState = { server: false, online: true, pending: false, error: null };
const emit = () => listeners.forEach(f => f(syncState));

let token = ls.get(K.token), srvRev = ls.get(K.rev) || 0, base = ls.get(K.base), version = 0, busy = false, timer = null, pollT = null;

/* Read-only pages (clients, quotes, statistics, names, demo accounts, a client's timeline) are mirrored on the device,
   so every tab opens offline with the data of the last time the app was online. */
const GC = 'isales.get.';
const cacheable = p => /^\/(clients|shares|client\/names|stats\?days=\d+|test|client\/[^/?]+\/events)$/.test(p);
const getCached = p => ls.get(GC + p);
const clearGetCache = () => { try { Object.keys(localStorage).filter(k => k.startsWith(GC)).forEach(k => localStorage.removeItem(k)); } catch (e) {} };
async function call(path, opt = {}) {
  const isGet = !opt.method || opt.method === 'GET', cc = isGet && cacheable(path);
  const r = await call0(path, opt);
  if (!cc) return r;
  if (r.status === 200) { const { status, ...body } = r; ls.set(GC + path, { at: Date.now(), body }); return r; }
  if (r.status === 0) { const c = getCached(path); if (c) return { status: 200, ...c.body, stale: true, staleAt: c.at }; }
  return r;
}
async function call0(path, opt = {}) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(API + path, { ...opt, signal: ctl.signal, cache: 'no-store', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(opt.headers || {}) } });
    const j = await r.json().catch(() => ({})); syncState.online = true; return { status: r.status, ...j };
  } catch (e) { syncState.online = false; return { status: 0, err: 'offline' }; } finally { clearTimeout(t); }
}
const remember = doc => { base = normDoc(doc); srvRev = doc.rev; ls.set(K.rev, srvRev); ls.set(K.base, base); };

/** Is there a server behind this app? (remembered, so offline starts keep working) */
export async function detectServer() {
  if (location.protocol.startsWith('http')) { const r = await call('/status'); if (r.status === 200 && 'seeded' in r) { ls.set(K.server, true); syncState.server = mode.server = true; syncState.seeded = r.seeded; } else if (r.status !== 0) { ls.set(K.server, false); } }
  if (!syncState.server && ls.get(K.server) && token) syncState.server = mode.server = true;
  emit(); if (syncState.server && token) startSync(); return syncState.server;
}
/** Server sign-in. On success the server's data replaces the local demo data. */
export async function serverLogin(id, password) {
  const r = await call('/login', { method: 'POST', body: JSON.stringify({ id, password }) });
  if (r.status === 0) return { err: 'needOnline' };
  if (r.err) return { err: r.err };
  clearGetCache(); token = r.token; ls.set(K.token, token); remember(r.doc); applyRemote(r.doc); startSync();
  const user = db.users.find(u => u.id === r.userId); return { ok: true, user, mustChange: !!user?.mustChange };
}
export function endSession() { token = null; ls.set(K.token, null); clearGetCache(); stopSync(); }
export const hasToken = () => !!token;
/** Upload one compressed image (admin) to the server's image table; returns { id, src: '/img/<id>' } or { err }. The document keeps only that URL. */
export async function uploadImage(blob, kind = 'photo') {
  if (!token) return { err: 'needOnline' };
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 60000);
  try {
    const r = await fetch(`${API}/img?kind=${kind}`, { method: 'POST', body: blob, signal: ctl.signal, cache: 'no-store', headers: { 'Content-Type': blob.type, Authorization: 'Bearer ' + token } });
    const j = await r.json().catch(() => ({})); syncState.online = true;
    return r.ok && j.src ? j : { err: j.err || 'badImage' };
  } catch (e) { return { err: 'needOnline' }; } finally { clearTimeout(t); }
}

function startSync() {
  if (!commitHooks.has(onCommit)) commitHooks.add(onCommit);
  clearInterval(pollT); pollT = setInterval(() => { if (!document.hidden) poll(); }, 30000);
  if (!wired) { wired = true; addEventListener('online', kick); addEventListener('focus', poll); document.addEventListener('visibilitychange', () => !document.hidden && poll());
    addEventListener('online', () => warmAll(true)); document.addEventListener('visibilitychange', () => !document.hidden && warmAll()); }
  kick().then(() => warmAll(true));
}
let wired = false, lastCs = null;
/** Something changed on the server for clients / quotes: refresh just those lists (and the timelines that changed). */
let lightAt = 0, lightT = null;
/** Refresh the lists at most once every 2 minutes per device (a burst of changes by the team becomes one refresh). */
function lightSoon(fast) {
  clearTimeout(lightT);
  lightT = setTimeout(() => { lightAt = Date.now(); light().finally(() => window.dispatchEvent(new CustomEvent('isales:cs'))); }, Math.max(0, (fast ? 20000 : 120000) - (Date.now() - lightAt)));
}
async function light() {
  const [cr] = await Promise.all([call('/clients'), listShares(), call('/client/names')]);
  const cl = (cr && cr.clients) || [];
  for (const c of cl.filter(c => (getCached(`/client/${c.id}/events`)?.body.u) !== c.updated).slice(0, 30)) { const r = await call0(`/client/${c.id}/events`); if (r.status === 200) { const { status, ...body } = r; ls.set(GC + `/client/${c.id}/events`, { at: Date.now(), body: { ...body, u: c.updated } }); } }
}
/** Download everything the dashboard and the tool need into the device cache (once signed in and online, then on every reconnect / every few minutes). */
let warmBusy = false, warmAt = 0;
export const warmState = { at: ls.get('isales.warmAt') || 0, busy: false };
export async function warmAll(force) {
  if (!token || warmBusy || !syncState.server || (!force && Date.now() - warmAt < 30 * 60000)) return;
  warmBusy = true; warmState.busy = true; warmAt = Date.now();
  try {
    await Promise.all([call('/clients'), call('/shares'), call('/client/names'), call('/stats?days=3650'), call('/test')]);
    if (!syncState.online) return;
    { const P = db.project, urls = [...P.photos.map(p => p.src), P.mapImage].filter(u => typeof u === 'string' && u.startsWith('/img/')); // project photos: saved in the device cache (the service worker keeps them) so the gallery works offline
      const cache = 'caches' in window ? await caches.open('isales-assets-v1').catch(() => null) : null; // same persistent cache the service worker uses for heavy files
      for (let i = 0; i < urls.length && syncState.online; i += 4) await Promise.all(urls.slice(i, i + 4).map(async u => { try { if (cache && await cache.match(u)) return; const r = await fetch(u); if (r.ok && cache) await cache.put(u, r.clone()); } catch (e) {} })); }
    for (const d of [7, 30, 90, 365]) await call('/stats?days=' + d);
    // every client's timeline (only the ones that changed since the last download)
    const cl = (await call('/clients')).clients || [], todo = cl.filter(c => (getCached(`/client/${c.id}/events`)?.body.u) !== c.updated).slice(0, 400);
    for (let i = 0; i < todo.length && syncState.online; i += 4) await Promise.all(todo.slice(i, i + 4).map(async c => { const r = await call0(`/client/${c.id}/events`); if (r.status === 200) { const { status, ...body } = r; ls.set(GC + `/client/${c.id}/events`, { at: Date.now(), body: { ...body, u: c.updated } }); } }));
    if (syncState.online) { warmState.at = Date.now(); ls.set('isales.warmAt', warmState.at); window.dispatchEvent(new CustomEvent('isales:warm')); }
  } finally { warmBusy = false; warmState.busy = false; }
}
function stopSync() { clearInterval(pollT); commitHooks.delete(onCommit); }
function onCommit() { version++; syncState.pending = dirty() || pendingPw(); emit(); clearTimeout(timer); timer = setTimeout(kick, 350); }
const dirty = () => !!base && !same(strip(exportDoc()), strip(base));
const strip = d => { const c = { ...d, rev: 0 }; return c; };

/** Send everything pending now and wait until the server has it. */
export async function flush() { clearTimeout(timer); for (let i = 0; i < 20 && busy; i++) await new Promise(r => setTimeout(r, 150)); await kick(); }
async function kick() { if (busy || !token) return; busy = true; try { await push(); } finally { busy = false; } await poll(); }
async function push() {
  for (let i = 0; i < 4; i++) {
    if (!dirty() && !pendingPw()) { syncState.pending = false; emit(); return; }
    const v = version, doc = exportDoc();
    const r = await call('/doc', { method: 'PUT', body: JSON.stringify({ baseRev: srvRev, doc }) });
    if (r.status === 0) { syncState.pending = true; emit(); return; }
    if (r.status === 401) { onAuthLost(); return; }
    if (r.status === 200) { remember(r.doc); if (v === version) applyRemote(r.doc); else { /* edited meanwhile: keep local, merge on next round */ } syncState.error = null; continue; }
    if (r.status === 409) { const merged = merge3(base, exportDoc(), r.doc); remember(r.doc); applyRemote(merged); if (merged._newConflicts?.length) { const codes = merged._newConflicts; delete merged._newConflicts; window.dispatchEvent(new CustomEvent('isales:conflict', { detail: { codes } })); } continue; }
    syncState.error = r.err || 'denied'; console.warn('[sync] save rejected', r.status, r.err); window.dispatchEvent(new CustomEvent('isales:syncerror', { detail: { status: r.status, err: r.err } })); remember(base || r.doc); if (r.doc) applyRemote(r.doc); else await pullNow(); syncState.pending = false; emit(); return;
  }
  syncState.pending = false; emit(); // saved on the server; never leave the «sending» bar stuck
}
const pendingPw = () => db.users.some(u => typeof u.password === 'string');
async function pullNow() { const r = await call('/doc?rev=0'); if (r.doc) { remember(r.doc); applyRemote(r.doc); } }
async function poll() {
  if (!token || busy || dirty() || pendingPw()) return;
  const r = await call('/doc?rev=' + srvRev + '&c=' + encodeURIComponent(lastCs || '')); emit();
  if (r.status === 401) return onAuthLost();
  if (r.cs && r.cs !== lastCs) { const first = lastCs == null, old = lastCs; lastCs = r.cs; if (!first) { const P = s => String(s || '').split(/[|:]/); const fast = P(old)[0] !== P(r.cs)[0] || P(old)[4] !== P(r.cs)[4]; lightSoon(fast); } } // a new / edited client or catalog request refreshes within ~20 s; the rest is batched (2 min)
  if (r.doc && !dirty()) { remember(r.doc); applyRemote(r.doc); }
}
function onAuthLost() { endSession(); syncState.error = 'auth'; emit(); window.dispatchEvent(new CustomEvent('isales:authlost')); }

/** Three-way merge: base = what this device last got from the server, local = now, server = latest on the server. */
function merge3(base, local, server) {
  const out = clone(server); out.conflicts ||= []; out.audit ||= [];
  const created = [];
  const roleOf = id => (out.users.find(u => u.id === id) || {}).role, nameOf = id => (out.users.find(u => u.id === id) || {}).name || '—';
  for (const [code, l] of Object.entries(local.units)) {
    const b = base.units[code]; if (!b || same(l, b)) continue;
    const s = server.units[code]; if (!s) continue;
    if (same(s, b) || s.rev === b.rev) { out.units[code] = l; continue; }       // nobody else touched it: our change goes in
    const patch = {}, from = {};                                                // someone was faster: ours becomes a conflict for the higher-up
    for (const k of ['status', 'area', 'dims', 'loc', 'acts']) if (!same(l[k], b[k])) { patch[k] = l[k]; from[k] = s[k]; }
    if (Object.keys(patch).length) created.push(code), out.conflicts.unshift({ id: 'c' + Math.random().toString(36).slice(2, 9), at: Date.now(), code, by: l.updatedBy, byName: nameOf(l.updatedBy), byRole: roleOf(l.updatedBy) || 'rep', patch, from, state: 'open' });
  }
  for (const k of ['project', 'users', 'discounts', 'titles']) if (!same(local[k], base[k])) out[k] = local[k];
  for (const k of ['audit', 'conflicts']) {
    const ids = new Set((out[k] || []).map(x => x.id)), bm = new Map((base[k] || []).map(x => [x.id, x]));
    for (const x of local[k] || []) { if (!ids.has(x.id)) (out[k] ||= []).push(x); else if (!same(x, bm.get(x.id))) out[k] = out[k].map(y => y.id === x.id ? x : y); }
    out[k].sort((a, b) => b.at - a.at);
  }
  Object.defineProperty(out, '_newConflicts', { value: created, enumerable: false, configurable: true });
  return out;
}

/* ---------- client links (web page instead of a PDF file) ---------- */
/** Create a link for the chosen units. Returns {id,url} or {err} (status 0 = offline). */
export async function createShare(payload) { const r = await call('/share', { method: 'POST', body: JSON.stringify(payload) }); return r.id ? { id: r.id, url: r.url, client: r.client, dup: r.dup } : { err: r.err || 'fail', status: r.status }; }
/** Plain call to the server API (clients). Returns the JSON plus `status`. */
export const api = (path, body, method) => call(path, body === undefined && !method ? {} : { method: method || 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
export const setShareChannel = (id, ch) => call(`/share/${id}/ch`, { method: 'POST', body: JSON.stringify({ ch }) });
/** Link statistics (own links for an employee, everyone's for managers / admin). */
export async function listShares() {
  // The first call (and one every 6 hours) downloads the list; the others only ask for what changed since, and merge it into the copy kept on the device.
  let have = null, at = +ls.get('isales.shares.at') || 0; try { have = JSON.parse(localStorage.getItem('isales.shares.v1')); } catch (e) {}
  const delta = Array.isArray(have) && have.length && at && Date.now() - at < 6 * 3600e3 && !ls.get('isales.shares.full');
  const r = await call(delta ? '/shares?since=' + (ls.get('isales.shares.since') || 0) : '/shares');
  if (!r.shares) return { err: r.err || 'fail', status: r.status };
  let list = r.shares;
  if (r.delta) { const m = new Map(have.map(x => [x.id, x])); for (const x of r.shares) m.set(x.id, x); list = [...m.values()].sort((a, b) => b.created - a.created).slice(0, 4000); }
  else ls.set('isales.shares.at', Date.now());
  if (r.at && !r.stale) ls.set('isales.shares.since', r.at - 5000); // a little overlap so nothing falls between two calls
  try { localStorage.setItem('isales.shares.v1', JSON.stringify(list)); } catch (e) {}
  return { shares: list };
}
