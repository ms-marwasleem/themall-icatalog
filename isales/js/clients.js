// Clients (follow-up): data lives on the server (D1 table `clients`); this module is the dashboard's cache + API wrapper.
// Every action that changes a client is also written to the activity log through db.logClient.
import { api } from './sync.js';
import { mode, db, logClient } from './data/db.js';

export const STATUSES = ['new', 'interested', 'negotiating', 'reserved', 'sold', 'notint'];
export const STATUS_COLOR = { new: '#5B9BE6', interested: '#E2BC70', negotiating: '#E8894A', reserved: '#9CA2B2', sold: '#48C484', notint: '#DE5454' };
export const store = { list: [], loaded: false, error: null };
const subs = new Set(); let inflight = null;
export const onClients = fn => (subs.add(fn), () => subs.delete(fn));
const emit = () => subs.forEach(f => f(store));
export const serverMode = () => mode.server;

/** Reload the list from the server (de-duplicated). */
export async function refresh() {
  if (!mode.server) { store.error = 'needServer'; emit(); return store; }
  if (inflight) return inflight;
  inflight = (async () => { const r = await api('/clients', undefined, 'GET'); inflight = null;
    if (r.clients) { store.list = r.clients; store.loaded = true; store.error = null; } else if (r.status === 0 && store.loaded) { /* offline: keep what we have */ } else store.error = r.err || 'fail';
    emit(); return store; })();
  return inflight;
}
const after = async (r, log) => { if (r.status === 200 && r.ok) { if (log) logClient(log.user, log.action, log.target, log.detail); await refresh(); } return r; };
export const addClient = (user, body) => api('/client', body).then(r => after(r, r.ok && { user, action: 'client.add', target: body.name || body.phone }));
export const editClient = (user, c, patch, action = 'client.update') => api(`/client/${c.id}`, patch).then(r => after(r, { user, action, target: c.name || c.phone, detail: { patch } }));
export const callClient = (user, c) => api(`/client/${c.id}/call`, {}).then(r => after(r, { user, action: 'client.call', target: c.name || c.phone, detail: { n: r.calls } }));
export const transferClient = (user, c, to) => api(`/client/${c.id}/transfer`, { to }).then(r => after(r, { user, action: 'client.transfer', target: c.name || c.phone, detail: { to: db.users.find(u => u.id === to)?.name } }));
export const deleteClient = (user, c) => api(`/client/${c.id}/delete`, {}).then(r => after(r, { user, action: 'client.delete', target: c.name || c.phone }));
export const markSeen = c => api(`/client/${c.id}/seen`, {}).then(refresh);
export const clientEvents = id => api(`/client/${id}/events`, undefined, 'GET');

/* ---- tab badges: clients transferred to me (not yet seen) and overdue follow-ups ---- */
export const isOverdue = c => !!c.follow && c.follow < Date.now() && !['sold', 'notint'].includes(c.status);
export const movedToMe = (user, list = store.list) => list.filter(c => c.uid === user.id && c.seen === 0);
export const overdueFor = (user, list = store.list) => list.filter(c => (c.uid === user.id) && isOverdue(c));
export const badgeCount = user => movedToMe(user).length + overdueFor(user).length;

/** Keep the cache fresh while the dashboard is open. */
let timer = null;
export function startPolling() { if (timer || !mode.server) return; refresh(); timer = setInterval(() => { if (!document.hidden) refresh(); }, 25000); }
export function stopPolling() { clearInterval(timer); timer = null; }
