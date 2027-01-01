// Catalog requests ("request a viewing / call" sent from iCATALOG): server list + tiny cache. Reps receive them; managers/admin see the report.
import { api } from './sync.js';
import { mode } from './data/db.js';

const LS = 'isales.inq.v1';
const rd = () => { try { return JSON.parse(localStorage.getItem(LS)) || []; } catch { return []; } };
export const inq = { list: rd(), loaded: false, error: null };
const subs = new Set(); let inflight = null;
export const onInquiries = fn => (subs.add(fn), () => subs.delete(fn));
const emit = () => subs.forEach(f => f(inq));
export async function refreshInquiries() {
  if (!mode.server) return inq;
  if (inflight) return inflight;
  inflight = (async () => { const r = await api('/inquiries', undefined, 'GET'); inflight = null;
    if (r.items) { inq.list = r.items; inq.loaded = true; inq.error = null; try { localStorage.setItem(LS, JSON.stringify(r.items.slice(0, 300))); } catch (e) { /* storage full */ } } else if (r.status !== 0) inq.error = r.err || 'fail';
    emit(); return inq; })();
  return inflight;
}
/** The first employee to take a request wins; the others get err 'taken' with the winner's name. */
export const takeInquiry = id => api(`/inquiry/${id}/take`, {}).then(async r => { await refreshInquiries(); return r; });
/** Red badge on the tab: new requests, for every dashboard user (employees take them; managers / admin are told a request arrived). */
export const inquiryBadge = user => user ? inq.list.filter(x => x.status === 'new').length : 0;
let on = false;
export function startInquiries() { if (on || !mode.server) return; on = true; refreshInquiries(); addEventListener('isales:cs', refreshInquiries); }
export function stopInquiries() { on = false; removeEventListener('isales:cs', refreshInquiries); }
