// Catalog requests ("request a viewing / call" sent from iCATALOG): server list + tiny cache. Only admin and employees with the «viewCatalog» permission see them and give each one to an employee.
import { api } from './sync.js';
import { mode, logClient } from './data/db.js';
import { perm } from './core/permissions.js';

const LS = 'isales.inq.v1';
const rd = () => { try { return JSON.parse(localStorage.getItem(LS)) || []; } catch { return []; } };
export const inq = { list: rd(), loaded: false, error: null, settings: { mode: 'manual', scope: 'all', ids: [] }, staff: [] };
const subs = new Set(); let inflight = null;
export const onInquiries = fn => (subs.add(fn), () => subs.delete(fn));
const emit = () => subs.forEach(f => f(inq));
export async function refreshInquiries() {
  if (!mode.server) return inq;
  if (inflight) return inflight;
  inflight = (async () => { const r = await api('/inquiries', undefined, 'GET'); inflight = null;
    if (r.items) { inq.list = r.items; inq.settings = r.settings || inq.settings; inq.staff = r.staff || [];  inq.loaded = true; inq.error = null; try { localStorage.setItem(LS, JSON.stringify(r.items.slice(0, 300))); } catch (e) { /* storage full */ } } else if (r.status !== 0) inq.error = r.err || 'fail';
    emit(); return inq; })();
  return inflight;
}
/** Gives a request to an employee: he gets the client («عميل جديد») in his list and a notification. */
export const assignInquiry = (id, uid) => api(`/inquiry/${id}/assign`, { uid }).then(async r => { await refreshInquiries(); return r; });
/** Deletes a request (the client already created from it stays) and writes the log entry. */
export const deleteInquiry = (user, q) => api(`/inquiry/${q.id}/delete`, {}).then(async r => { if (r.ok) logClient(user, 'inquiry.delete', q.name || q.phone, { unit: q.unit || '' }); await refreshInquiries(); return r; });
/** Distribution mode (manual / automatic in rotation) and who is in the rotation. */
export const saveInqSettings = st => api('/inquiries/settings', st).then(async r => { await refreshInquiries(); return r; });
/** Red badge on the tab: new requests, only for whoever may see them. */
export const inquiryBadge = user => user && perm(user, 'viewCatalog') ? inq.list.filter(x => x.status === 'new').length : 0;
/** New requests nobody was given for more than a day (shown as its own alert; the «new» badge counts only the fresher ones, so the tab number is the sum). */
export const inquiryOld = user => user && perm(user, 'viewCatalog') ? inq.list.filter(x => x.status === 'new' && Date.now() - x.created > 864e5).length : 0;
let on = false;
export function startInquiries(user) { if (on || !mode.server || !perm(user, 'viewCatalog')) return; on = true; refreshInquiries(); addEventListener('isales:cs', refreshInquiries); }
export function stopInquiries() { on = false; removeEventListener('isales:cs', refreshInquiries); }
