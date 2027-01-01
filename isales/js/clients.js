// Clients (follow-up): data lives on the server (D1 table `clients`); this module is the dashboard's cache + API wrapper.
// Every action that changes a client is also written to the activity log through db.logClient.
import { api } from './sync.js';
import { mode, db, logClient } from './data/db.js';
import { v } from './ui/palette.js';

/** The sales pipeline, in order: new -> contact (interested) -> viewing -> negotiation -> reservation -> contract (sold); notint = lost (always with a reason). */
export const STATUSES = ['new', 'interested', 'quoted', 'viewing', 'negotiating', 'reserved', 'sold', 'notint'];
export const LOST = ['price', 'competitor', 'postponed', 'location', 'payment', 'noanswer', 'other'];
export const STATUS_COLOR = { new: v('viz-st1'), interested: v('viz-st2'), quoted: v('viz-st3'), viewing: v('viz-st4'), negotiating: v('viz-st5'), reserved: v('viz-gold'), sold: v('viz-green'), notint: v('viz-red') };
const LS = 'isales.clients.v1', OB = 'isales.clients.outbox.v1';
const rd = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full */ } };
const cached = rd(LS, null);
export const store = { list: cached || [], loaded: !!cached, error: null, pending: rd(OB, []).length, more: !!rd('isales.clients.more', false) };
const save = () => { wr(LS, store.list.slice(0, 5000)); wr('isales.clients.more', store.more); }; // the device keeps the 5000 most recent; older ones are searched on the server
const byNewest = (a, b) => (b.updated || 0) - (a.updated || 0);
/** Merge rows from the server into the list (same id = replace). */
const merge = rows => { const m = new Map(store.list.map(c => [c.id, c])); for (const c of rows) m.set(c.id, c); store.list = [...m.values()].sort(byNewest); };
const subs = new Set(); let inflight = null;
export const onClients = fn => (subs.add(fn), () => subs.delete(fn));
const emit = () => subs.forEach(f => f(store));
export const serverMode = () => mode.server;

/** Reload the list from the server (de-duplicated). */
export async function refresh(retry = false) {
  if (!mode.server) { if (!store.loaded) store.error = 'needServer'; emit(); return store; }
  if (inflight) return inflight;
  inflight = (async () => { await flush();
    // the first load (and one every 6 hours) takes the newest page; the others only ask what changed since and merge it
    const at = +rd('isales.clients.at', 0), delta = store.loaded && store.list.length && at && Date.now() - at < 6 * 3600e3;
    const r = await api(delta ? '/clients?since=' + (+rd('isales.clients.since', 0) || 0) : '/clients', undefined, 'GET'); inflight = null;
    if (r.clients) { if (!store.pending) { if (r.delta) { merge(r.clients); if (!store.more && r.n != null && store.list.length !== r.n && !retry) { wr('isales.clients.at', 0); inflight = null; return refresh(true); } } else { store.list = r.clients; store.more = !!r.more; wr('isales.clients.at', Date.now()); } if (r.at) wr('isales.clients.since', r.at - 5000); save(); } store.loaded = true; store.error = null; } else if (r.status === 0 && store.loaded) { /* offline: keep what we have */ } else store.error = r.err || 'fail';
    emit(); return store; })();
  return inflight;
}
/** Load the next older page of clients. */
export async function loadOlder() {
  const last = store.list.length ? store.list[store.list.length - 1].updated : 0; if (!last || !mode.server) return 0;
  const r = await api('/clients?before=' + last, undefined, 'GET'); if (!r.clients) return 0;
  merge(r.clients); store.more = !!r.more; save(); emit(); return r.clients.length;
}
/** Search the whole database (name, phone or e-mail): finds clients older than the pages loaded on this device. */
export async function searchServer(q) {
  if (!mode.server || !q.trim()) return 0;
  const r = await api('/clients?q=' + encodeURIComponent(q.trim()), undefined, 'GET'); if (!r.clients) return -1;
  merge(r.clients); save(); emit(); return r.clients.length;
}
/* ---- offline: writes are applied locally at once, queued, and sent when the connection returns ---- */
const outbox = () => rd(OB, []);
const setOut = o => { wr(OB, o); store.pending = o.length; };
function local(path, body) {
  let m;
  if (path === '/client') { store.list.unshift({ calls: 0, status: 'new', created: Date.now(), seen: 1, origin: 'isales', phones: [], emails: [], senders: [], ...body, id: 'tmp-' + Date.now().toString(36) }); }
  else if ((m = path.match(/^\/client\/([^/]+)(?:\/(call|followup|fudel|seen|delete|transfer))?$/))) {
    const c = store.list.find(x => x.id === m[1]); if (!c) return;
    if (m[2] === 'delete') store.list = store.list.filter(x => x !== c); else if (m[2] === 'call') { c.calls = (c.calls || 0) + 1; c.last_call = Date.now(); } else if (m[2] === 'followup') { c.calls = (c.calls || 0) + 1; c.fu = { call: 0, wa: 0, mail: 0, meet: 0, ...(c.fu || {}) }; c.fu[body.ch] = (c.fu[body.ch] || 0) + 1; c.last_fu = Date.now(); } else if (m[2] === 'fudel') { c.calls = Math.max(0, (c.calls || 0) - 1); if (c.fu && c.fu[body.ch]) c.fu[body.ch]--; } else if (m[2] === 'seen') c.seen = 1; else if (m[2] === 'transfer') { c.uid = body.to; } else { if (body.pfl) body = { ...body, pfl: { ...(c.pfl || {}), ...body.pfl } }; Object.assign(c, body); }
  }
  save();
}
/** Send a write; if the server cannot be reached keep it and apply it locally. */
async function write(path, body) {
  const q = outbox();
  if (!q.length) { const r = await api(path, body); if (r.status !== 0) return r; }
  const tmp = path.match(/^\/client\/(tmp-[^/]+)\/?([a-z]*)$/);
  if (tmp) { // a client created offline and not yet sent: fold the change into its queued creation
    const add = q.find(x => x.tmp === tmp[1]); if (add && !tmp[2]) Object.assign(add.body, body); else if (add && tmp[2] === 'delete') q.splice(q.indexOf(add), 1);
    setOut(q); local(path, body); emit(); return { status: 200, ok: true, queued: true };
  }
  const item = { path, body }; if (path === '/client') item.tmp = null;
  q.push(item); setOut(q); local(path, body); if (path === '/client') item.tmp = store.list[0].id, setOut(q); emit();
  return { status: 200, ok: true, queued: true };
}
let flushing = null;
async function flush() {
  if (flushing) return flushing;
  return flushing = (async () => { let q = outbox(), done = false;
    while (q.length) { const it = q[0], r = await api(it.path, it.body); if (r.status === 0) break; q.shift(); done = true;
      if (it.tmp && r.id) q.forEach(x => { if (x.path.includes(it.tmp)) x.path = x.path.replace(it.tmp, r.id); }); setOut(q); }
    flushing = null; return done; })();
}
addEventListener('online', () => { if (mode.server) refresh(); });
const after = async (r, log) => { if (r.status === 404 && r.err === 'clientNotFound') { wr('isales.clients.at', 0); await refresh(); return r; } if (r.status === 200 && r.ok) { if (log) logClient(log.user, log.action, log.target, log.detail); await refresh(); } return r; };
export const addClient = (user, body) => write('/client', body).then(r => after(r, r.ok && { user, action: 'client.add', target: body.name || body.phone }));
export const editClient = (user, c, patch, action = 'client.update') => write(`/client/${c.id}`, patch).then(r => after(r, { user, action, target: c.name || c.phone, detail: { patch } }));
export const callClient = (user, c) => write(`/client/${c.id}/call`, {}).then(r => after(r, { user, action: 'client.call', target: c.name || c.phone, detail: { n: r.calls } }));
/** Follow-up log: ch = 'call' | 'wa' | 'mail' | 'meet', text = optional note. Returns the server answer (the new entry's time is read back from the history when it is removed). */
export const followClient = (user, c, ch, text = '') => write(`/client/${c.id}/followup`, { ch, text }).then(r => after(r, { user, action: 'client.followup', target: c.name || c.phone, detail: { ch } }));
export const unfollowClient = (user, c, at, ch) => write(`/client/${c.id}/fudel`, { at, ch }).then(r => after(r, { user, action: 'client.fudel', target: c.name || c.phone, detail: { ch } }));
export const transferClient = (user, c, to) => write(`/client/${c.id}/transfer`, { to }).then(r => after(r, { user, action: 'client.transfer', target: c.name || c.phone, detail: { to: db.users.find(u => u.id === to)?.name } }));
/** Merge another record of the same person (`fromId`) INTO this client: numbers, e-mails, notes, tags, linked unit, quotes, tasks, requests and history all move here; the other record is deleted. */
export const mergeClient = (user, c, fromId) => write(`/client/${c.id}/merge`, { from: fromId }).then(r => { if (r.status === 200 && r.ok) { store.list = store.list.filter(x => x.id !== fromId); save(); } return after(r, r.ok && { user, action: 'client.merge', target: c.name || c.phone }); });
export const deleteClient = (user, c) => write(`/client/${c.id}/delete`, {}).then(r => after(r, { user, action: 'client.delete', target: c.name || c.phone }));
export const markSeen = c => write(`/client/${c.id}/seen`, {}).then(refresh);
export const clientEvents = id => api(`/client/${id}/events`, undefined, 'GET');

/* ---- tab badges: clients transferred to me (not yet seen) and overdue follow-ups ---- */
export const isOverdue = c => !!c.follow && c.follow < Date.now() && !['sold', 'notint'].includes(c.status);
/** New clients: added by someone else (or from the catalog) since this user last had the «العملاء» tab open. The first time on a device nothing counts as new. */
const SEEN_KEY = u => 'isales.newcl.' + u.id;
export const markClientsSeen = user => { try { localStorage.setItem(SEEN_KEY(user), String(Date.now())); } catch { /* storage full */ } };
export const newClientsFor = (user, list = store.list) => {
  let at = 0; try { at = +localStorage.getItem(SEEN_KEY(user)) || 0; } catch { /* private mode */ }
  if (!at) { markClientsSeen(user); return list.filter(c => c.uid === 'catalog').length; }
  return list.filter(c => c.uid === 'catalog' || (c.created > at && c.uid !== user.id)).length;
};
export const movedToMe = (user, list = store.list) => list.filter(c => c.uid === user.id && c.seen === 0);
export const overdueFor = (user, list = store.list) => list.filter(c => (true) && isOverdue(c));
export const badgeCount = user => movedToMe(user).length + overdueFor(user).length;
export const taskBadge = user => dueTasks(user).length;

/** Keep the cache fresh while the dashboard is open. */
/* No timer: the sync poll (every 30 s while visible) carries a tiny fingerprint; the lists are re-downloaded only when it changes. */
let timer = null;
export function startPolling() { if (timer || !mode.server) return; timer = true; refresh(); refreshTasks(); addEventListener('isales:cs', onCs); }
export function stopPolling() { timer = null; removeEventListener('isales:cs', onCs); }
const onCs = () => { if (mode.server) { refresh(); refreshTasks(); } };

/** Import rows read from a file (the server merges the ones that already exist by number / e-mail). Sent in batches of 300. */
export async function importRows(user, rows, onProgress, stage = 'new') {
  const tot = { added: 0, merged: 0, skipped: 0, bad: [], skips: [] };
  for (let i = 0; i < rows.length; i += 300) { const r = await api('/clients/import', { rows: rows.slice(i, i + 300), stage }); if (r.err || r.status !== 200) return { err: r.err || 'fail', ...tot };
    tot.added += r.added; tot.merged += r.merged; tot.skipped += r.skipped; tot.bad.push(...(r.bad || []).map(n => n + i)); tot.skips.push(...(r.skips || []).map(x => ({ row: x.row + i, why: x.why }))); onProgress?.(Math.min(rows.length, i + 300)); }
  logClient(user, 'client.import', String(rows.length), { added: tot.added, merged: tot.merged }); await refresh(); return tot;
}

/* ---- tasks / reminders: kept in the server table `tasks`; this is the cache the badge and the tasks tab read ---- */
export const tasks = { list: rd('isales.tasks.v1', []), loaded: false };
const tsubs = new Set(); export const onTasks = fn => (tsubs.add(fn), () => tsubs.delete(fn));
const temit = () => tsubs.forEach(f => f(tasks)); let tin = null;
export function refreshTasks() {
  if (!mode.server) return Promise.resolve(tasks); if (tin) return tin;
  return tin = api('/tasks', undefined, 'GET').then(r => { tin = null; if (r.tasks) { tasks.list = r.tasks; tasks.loaded = true; wr('isales.tasks.v1', r.tasks); temit(); } return tasks; });
}
const tafter = async (r, log) => { if (r.status === 200 && r.ok) { if (log) logClient(log.user, log.action, log.target); await Promise.all([refreshTasks(), refresh()]); } return r; };
export const addTask = (user, b) => api('/task', b).then(r => tafter(r, { user, action: 'task.add', target: b.title }));
export const editTask = (user, t, patch, action = 'task.update') => api('/task/' + t.id, patch).then(r => tafter(r, { user, action, target: t.title }));
export const doneTask = (user, t, done = true) => editTask(user, t, { done }, done ? 'task.done' : 'task.reopen');
export const deleteTask = (user, t) => api('/task/' + t.id, { delete: true }).then(r => tafter(r, { user, action: 'task.delete', target: t.title }));
const endOfToday = () => { const d = new Date(); d.setHours(23, 59, 59, 999); return d.getTime(); };
/** Open tasks of this employee that are due today or earlier (what the tab badge counts). */
export const dueTasks = user => tasks.list.filter(t => !t.done && t.uid === user.id && t.due <= endOfToday());

/** Interest temperature from what the client did: hot / warm / cold (null for sold or lost clients). Returns { k, pts, why[] }. Rules are deliberately simple and explained in the dashboard. */
export function temperature(c, now = Date.now()) {
  if (c.status === 'sold' || c.status === 'notint') return null;
  const D = 864e5, why = []; let pts = 0; const add = (n, w) => { pts += n; why.push(w); };
  if (c.status === 'reserved') add(6, 'reserved'); else if (c.status === 'negotiating') add(3, 'negotiating'); else if (c.status === 'viewing') add(2, 'viewing'); else if (c.status === 'quoted') add(1, 'quoted'); else if (c.status === 'interested') add(1, 'contacted');
  if (c.opens_n > 0) { add(2, 'opened'); if (c.opens_n >= 3) add(1, 'openedMany'); if (c.last_open && now - c.last_open <= 2 * D) add(2, 'recentOpen'); else if (c.last_open && now - c.last_open <= 7 * D) add(1, 'weekOpen'); if (c.gap != null && c.gap <= 36e5) add(1, 'fastOpen'); }
  else if (c.last_sent && now - c.last_sent > 2 * D) add(-2, 'notOpened');
  if ((c.calls || 0) >= 1) add(1, 'called');
  if ((c.offers || 0) >= 3) add(1, 'manyOffers');
  if (c.updated && now - c.updated > 14 * D) add(-2, 'stale');
  return { k: pts >= 5 ? 'hot' : pts >= 2 ? 'warm' : 'cold', pts, why };
}
export const TEMPS = ['hot', 'warm', 'cold'], TEMP_COLOR = { hot: v('viz-red'), warm: v('viz-gold'), cold: v('viz-blue') };
