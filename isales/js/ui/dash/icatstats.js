import { h } from '../dom.js';
import { isAdmin, userById } from '../../data/db.js';
import { getLang } from '../../i18n.js';
import { store } from '../../clients.js';
import { inq, onInquiries, refreshInquiries } from '../../inquiries.js';
import { perm } from '../../core/permissions.js';
import { pie } from './pie.js';
import { dtable } from './table.js';
import { unitChip } from './unitchips.js';
import { X } from './strings.js';
import { v } from '../palette.js';

/* iCATALOG statistics: ONE module for every number that comes from iCATALOG requests. The pages only place what this file builds:
   Statistics > العملاء (client source + conversion per source), Statistics > الوحدات (requests per unit), Statistics > الأداء (per employee), Reports > أداء iCATALOG. */
const DAY = 864e5, lg = () => (getLang() === 'en' ? 'en' : 'ar');
const L = {
  ar: { srcT: 'مصدر العملاء', srcConvT: 'التحويل حسب المصدر', src: 'المصدر', clients: 'العملاء', reserved: 'حجز', sold: 'بيع', conv: 'نسبة التحويل', reqUnitT: 'طلبات iCATALOG حسب الوحدة', general: 'طلب عام', reqs: 'الطلبات', unit: 'الوحدة', empT: 'طلبات iCATALOG لكل موظف', emp: 'الموظف', recv: 'طلبات مستلمة', item: 'البند', value: 'القيمة', assignedS: 'موزعة', convS: 'تحولت إلى حجز أو بيع', toAssign: 'من ورود الطلب إلى التوزيع', toContact: 'من التوزيع إلى أول تواصل', soldN: 'مباعة', none: 'لا توجد طلبات في هذه الفترة', noneAny: 'لا توجد طلبات',
    sum: { total: 'طلبات واردة', assigned: 'طلبات موزعة', waiting: 'طلبات لم توزع', old: 'لم توزع منذ أكثر من يوم', reservedN: 'تحولت إلى حجز', soldN: 'تحولت إلى بيع', rate: 'نسبة التحويل إلى حجز أو بيع', toAssign: 'متوسط الوقت حتى التوزيع', toContact: 'متوسط الوقت من التوزيع إلى أول تواصل' }, min: 'دقيقة', hr: 'ساعة', day: 'يوم' },
  en: { srcT: 'Client source', srcConvT: 'Conversion by source', src: 'Source', clients: 'Clients', reserved: 'Reserved', sold: 'Sold', conv: 'Conversion', reqUnitT: 'iCATALOG requests by unit', general: 'General request', reqs: 'Requests', unit: 'Unit', empT: 'iCATALOG requests per employee', emp: 'Employee', recv: 'Requests received', item: 'Item', value: 'Value', assignedS: 'Assigned', convS: 'Became reservation or sale', toAssign: 'Arrival to assignment', toContact: 'Assignment to first contact', soldN: 'Sold', none: 'No requests in this period', noneAny: 'No requests',
    sum: { total: 'Requests received', assigned: 'Requests assigned', waiting: 'Not assigned yet', old: 'Not assigned for over a day', reservedN: 'Became a reservation', soldN: 'Became a sale', rate: 'Conversion to reservation or sale', toAssign: 'Average time to assignment', toContact: 'Average time from assignment to first contact' }, min: 'min', hr: 'h', day: 'days' }
};
export const IL = () => L[lg()];
/** Where a client came from (column «اتسجل من»): one label set for the clients table and for the statistics. */
export const ORG = () => lg() === 'en'
  ? { col: 'Registered from', v: { catalog: 'From iCATALOG', isales: 'Entered by the employee from iSALES', direct: 'Added directly', import: 'Imported from an Excel file' } }
  : { col: 'اتسجل من', v: { catalog: 'من iCATALOG', isales: 'سجله الموظف من iSALES', direct: 'أُضيف مباشرة', import: 'استُورد من ملف إكسل' } };
export const canSeeIcat = user => isAdmin(user) || perm(user, 'viewCatalog');
export const dur = ms => { const T = IL(); return ms == null || !isFinite(ms) ? '—' : ms < 36e5 ? `${Math.max(1, Math.round(ms / 6e4))} ${T.min}` : ms < DAY ? `${Math.round(ms / 36e5)} ${T.hr}` : `${Math.round(ms / DAY * 10) / 10} ${T.day}`; };
const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
const avg = xs => { const v = xs.filter(x => x != null && x >= 0); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const isConv = c => c && (c.status === 'reserved' || c.status === 'sold');

/** The requests in a period (and of one employee when `who` is set), each joined with the client that was created from it. */
export function requests(lo = 0, hi = Infinity, who = '') {
  const byId = new Map(store.list.map(c => [c.id, c]));
  return inq.list.filter(q => q.created >= lo && q.created <= hi && (!who || q.taken_by === who)).map(q => ({ ...q, c: q.client_id ? byId.get(q.client_id) : null }));
}
/** Requests that nobody has been given for more than a day. */
export const oldWaiting = (list = inq.list) => list.filter(q => q.status === 'new' && Date.now() - q.created > DAY);
/** Summary numbers of a list of requests (from `requests()`). */
export function summary(rows) {
  const done = rows.filter(q => q.status !== 'new'), cs = done.map(q => q.c).filter(Boolean);
  return { total: rows.length, assigned: done.length, waiting: rows.length - done.length, old: oldWaiting(rows).length, reservedN: cs.filter(c => c.status === 'reserved').length, soldN: cs.filter(c => c.status === 'sold').length, conv: cs.filter(isConv).length,
    toAssign: avg(done.map(q => q.taken_at - q.created)), toContact: avg(done.map(q => q.c?.first_fu ? q.c.first_fu - q.taken_at : null)) };
}
/** Requests per unit, most requested first. Requests without a unit are counted as «طلب عام». */
export function byUnit(rows) { const m = new Map(); for (const q of rows) m.set(q.unit || '', (m.get(q.unit || '') || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); }
/** Per employee: requests received, average times, and what became a sale. */
export function byEmployee(rows) {
  const ids = [...new Set(rows.filter(q => q.taken_by).map(q => q.taken_by))];
  return ids.map(id => { const m = rows.filter(q => q.taken_by === id), s = summary(m); return { id, name: userById(id)?.name || m[0]?.by || '—', n: m.length, toAssign: s.toAssign, toContact: s.toContact, sold: s.soldN, conv: s.conv }; }).sort((a, b) => b.n - a.n);
}
/** Keeps a node's content in step with the requests list (loads it when the page opens). */
function live(node, paint, user) {
  const run = () => { if (!node.isConnected && node.dataset.shown) return false; node.dataset.shown = '1'; paint(); return true; };
  const off = onInquiries(() => { if (!run()) off(); });
  paint(); if (canSeeIcat(user)) refreshInquiries();
  return node;
}

/** Statistics > العملاء: where the clients came from (pie) and how many of each source became a reservation / sale. `list` = the clients in the chosen period. */
export function sourceCards(list) {
  const T = IL(), O = ORG().v, S = X().qt, keys = Object.keys(O), key = c => (O[c.origin] ? c.origin : 'isales');
  const rows = keys.map(k => { const m = list.filter(c => key(c) === k), r = m.filter(c => c.status === 'reserved').length, s = m.filter(c => c.status === 'sold').length; return { k, name: O[k], n: m.length, r, s, conv: m.length ? (r + s) / m.length : 0 }; }).filter(x => x.n);
  return [h('div.card2', {}, h('h4', {}, T.srcT), pie(rows.map(x => [x.name, x.n]), { empty: S.empty })),
    h('div.card2', {}, h('h4', {}, T.srcConvT), rows.length ? dtable({ cols: [{ key: 'name', label: T.src, type: 'ro', w: '16rem' }, { key: 'n', label: T.clients, type: 'ro', w: '8rem' }, { key: 'r', label: T.reserved, type: 'ro', w: '7rem' }, { key: 's', label: T.sold, type: 'ro', w: '7rem' }, { key: 'conv', label: T.conv, type: 'ro', get: x => Math.round(x.conv * 100) + '%', sort: x => x.conv, w: '9rem' }], rows: () => rows, onEdit: () => {}, count: n => String(n), filters: false }) : h('div.sub.dim', {}, S.empty))];
}

/** Statistics > الوحدات: requests per unit, most requested first (only for whoever may see the requests). */
export function unitRequestsCard(user) {
  if (!canSeeIcat(user)) return null;
  const T = IL(), card = h('div.card2', {});
  return live(card, () => { const rows = byUnit(requests()), top = rows.slice(0, 10), max = top[0]?.[1] || 1;
    card.replaceChildren(h('h4', {}, T.reqUnitT), ...(top.length ? top.map(([k, n]) => h('div.funrow', {}, k ? unitChip(k) : h('span.sub', {}, T.general), h('div.funbar', {}, h('i', { style: { width: n / max * 100 + '%', background: v('viz-gold') } })), h('b', {}, String(n)))) : [h('div.sub.dim', {}, T.noneAny)])); }, user);
}

/** Statistics > الأداء: one row per employee (requests in the chosen period). `range()` returns [from, to]. */
export function employeeRequestsCard(user, range, who = '') {
  if (!canSeeIcat(user)) return null;
  const T = IL(), card = h('div.card2', {});
  const api = live(card, () => { const [lo, hi] = range(), rows = byEmployee(requests(lo, hi, who));
    card.replaceChildren(h('h4', {}, T.empT), rows.length ? dtable({ cols: [{ key: 'name', label: T.emp, type: 'ro', w: '14rem' }, { key: 'n', label: T.recv, type: 'ro', w: '9rem' }, { key: 'toAssign', label: T.toAssign, type: 'ro', get: r => dur(r.toAssign), sort: r => r.toAssign ?? 1e15, w: '13rem' }, { key: 'toContact', label: T.toContact, type: 'ro', get: r => dur(r.toContact), sort: r => r.toContact ?? 1e15, w: '13rem' }, { key: 'sold', label: T.soldN, type: 'ro', w: '7rem' }], rows: () => rows, onEdit: () => {}, count: n => String(n), filters: false }) : h('div.sub.dim', {}, T.none)); }, user);
  return api;
}

/** Reports > أداء iCATALOG: the three blocks. `c` = the collected report context ({ lo, hi, who }). */
export const reportBlocks = c => {
  const T = IL(), heads = { sum: [T.item, T.value], unit: [T.unit, T.reqs, T.assignedS, T.reserved, T.sold], emp: [T.emp, T.recv, T.toAssign, T.toContact, T.convS, T.soldN] }, rows = requests(c.lo || 0, c.hi ?? Infinity, c.who || ''), s = summary(rows);
  return { sum: { head: heads.sum, rows: [[T.sum.total, s.total], [T.sum.assigned, s.assigned], [T.sum.waiting, s.waiting], [T.sum.old, s.old], [T.sum.reservedN, s.reservedN], [T.sum.soldN, s.soldN], [T.sum.rate, pct(s.conv, s.assigned)], [T.sum.toAssign, dur(s.toAssign)], [T.sum.toContact, dur(s.toContact)]] },
    unit: { head: heads.unit, rows: byUnit(rows).map(([k, n]) => { const m = rows.filter(q => (q.unit || '') === k), x = summary(m); return [k || T.general, n, x.assigned, x.reservedN, x.soldN]; }) },
    emp: { head: heads.emp, rows: byEmployee(rows).map(r => [r.name, r.n, dur(r.toAssign), dur(r.toContact), r.conv, r.sold]) } };
};
