import { onTabReset } from './dashnav.js';
import { h } from '../dom.js';
import { perm } from '../../core/permissions.js';
import { db, isAdmin, listPriceOf, locName } from '../../data/db.js';
import { getLang } from '../../i18n.js';
import { listShares } from '../../sync.js';
import { store, refresh, isOverdue } from '../../clients.js';

// One time filter (last week / last month / custom / all + employee) shared by the Overview and the Reports tab.
// All numbers come from data already on the device (unit table, activity log, quotes cache, clients cache), so it works offline.
export const DAY = 864e5;
/** What a sale is worth: the sale record written with the sale (or, when it was edited afterwards, the newest one on the unit); sales made before sale records existed stay at the default plan's price. */
const soldValue = (a, u) => { const later = db.audit.find(x => x.action === 'unit.update' && x.target === a.target && x.at >= a.at && x.detail?.to?.sale !== undefined); const sale = later ? later.detail.to.sale : a.detail?.to?.sale; return sale?.value > 0 ? sale.value : listPriceOf(u); };
const made = [];
export const P = { range: 'all', from: '', to: '', emp: '' };
export const mkPeriod = (range = 'all') => { const o = { range, from: '', to: '', emp: '' }; made.push([o, range]); return o; };
made.push([P, 'all']);
onTabReset(() => made.forEach(([o, r]) => Object.assign(o, { range: r, from: '', to: '', emp: '' })));
/** [from, to] in ms for a period state (0 / Infinity when open-ended). */
export const bounds = S => { const now = Date.now(); return [S.range === 'w' ? now - 7 * DAY : S.range === 'm' ? now - 30 * DAY : S.range === 'custom' && S.from ? new Date(S.from + 'T00:00').getTime() : 0, S.range === 'custom' && S.to ? new Date(S.to + 'T23:59:59').getTime() : Infinity]; };
const lg = () => getLang() === 'en' ? 'en' : 'ar';
const L = { ar: { title: 'الفترة الزمنية', r: { all: 'الكل', w: '7 أيام', m: '30 يومًا', custom: 'تحديد فترة' }, from: 'من', to: 'إلى', emp: 'الموظف', allEmp: 'كل الموظفين', bad: 'تاريخ البداية بعد تاريخ النهاية' },
  en: { title: 'Period', r: { all: 'All', w: '7 days', m: '30 days', custom: 'Custom range' }, from: 'From', to: 'To', emp: 'Employee', allEmp: 'All employees', bad: 'The start date is after the end date' } };
export const PL = () => L[lg()];
export const canSeeTeam = user => perm(user, 'viewTeamStats');

/** THE time filter used by every dashboard tab: title + chips (last week / last month / custom / all) + date inputs + optional employee picker. S = state from mkPeriod(). */
export function periodFilter(S, onChange, { emps } = {}) {
  const T = PL();
  return h('div.pfilter', {},
    h('div.chips.pbar', {}, ...['all', 'w', 'm', 'custom'].map(k => h('button.pill.sm' + (S.range === k ? '.on' : ''), { onclick: () => { S.range = k; onChange(); } }, T.r[k])),
      S.range === 'custom' ? h('span.pf-dates', {}, h('label', {}, T.from), h('input.numin.sm', { type: 'date', value: S.from, onchange: e => { S.from = e.target.value; onChange(); } }), h('label', {}, T.to), h('input.numin.sm', { type: 'date', value: S.to, onchange: e => { S.to = e.target.value; onChange(); } })) : null,
      emps ? h('select.dsel.sm', { 'aria-label': T.emp, onchange: e => { S.emp = e.target.value; onChange(); } }, h('option', { value: '' }, T.allEmp), emps.map(u => h('option', { value: u.id, selected: u.id === S.emp }, u.name))) : null));
}
export const periodBar = (user, onChange) => periodFilter(P, onChange, { emps: canSeeTeam(user) ? db.users.filter(u => !u.superAdmin) : null });
export const periodBad = (S = P) => S.range === 'custom' && S.from && S.to && S.from > S.to;

const readShares = () => { try { return JSON.parse(localStorage.getItem('isales.shares.v1')) || []; } catch { return []; } };
/** Collects the data for the chosen period + employee filter + role scope (reps only see their own work). */
export async function collect(user, { fresh = true } = {}) {
  const all = canSeeTeam(user), now = Date.now();
  const lo = P.range === 'w' ? now - 7 * DAY : P.range === 'm' ? now - 30 * DAY : P.range === 'custom' && P.from ? new Date(P.from + 'T00:00').getTime() : 0, hi = P.range === 'custom' && P.to ? new Date(P.to + 'T23:59:59').getTime() : Infinity;
  const who = all ? P.emp : user.id, inR = at => at >= lo && at <= hi, mine = id => !who || id === who;
  // the quotes / clients copies on this device are filled only when their tab was opened: when they are still empty (first sign-in on a device) fetch them now, otherwise the overview shows zeros
  fresh = fresh || localStorage.getItem('isales.shares.v1') == null || !store.loaded;
  let shares = readShares(); const r = fresh ? await listShares() : {}; if (r.shares) { shares = r.shares; try { localStorage.setItem('isales.shares.v1', JSON.stringify(shares)); } catch { /* full */ } }
  shares = shares.filter(s => inR(s.created) && mine(s.uid));
  const cs = (fresh ? await refresh().catch(() => store) : store).list || store.list, lateAll = cs.filter(isOverdue).filter(x => !who || (x.senders || []).includes(who));
  const clients = cs.filter(x => inR(x.created || 0) && (!who || (x.senders || []).includes(who)));
  const aud = db.audit.filter(a => inR(a.at) && mine(a.by));
  const ev = { sold: [], reserved: [], all: [] };
  for (const a of aud) { const st = a.action === 'unit.update' && a.detail?.to?.status; if (!st || !['sold', 'reserved', 'available'].includes(st)) continue; const u = db.units[a.target]; if (!u) continue;
    const e = { at: a.at, by: a.by, byName: a.byName, code: a.target, floor: u.floor, loc: locName(u, lg()), op: st, price: st === 'sold' ? soldValue(a, u) : listPriceOf(u) }; if (st !== 'available') ev[st].push(e); ev.all.push(e); }
  // a unit that is sold and carries a sale record but has no «sold» entry in the log (sold before the record existed, or the log entry is gone): the sale record itself is the event
  for (const u of Object.values(db.units)) { const s = u.sale; if (u.status !== 'sold' || !(s?.value > 0) || ev.sold.some(e => e.code === u.code)) continue; const at = s.at || Date.parse(u.updatedAt) || 0;
    if (!inR(at) || !mine(s.by)) continue; const e = { at, by: s.by, byName: s.byName, code: u.code, floor: u.floor, loc: locName(u, lg()), op: 'sold', price: s.value }; ev.sold.push(e); ev.all.push(e); }
  ev.all = ev.all.filter(e => e.op !== 'available');
  return { shares, clients, late: lateAll, aud, ev, units: Object.values(db.units).sort((a, b) => String(a.code).localeCompare(String(b.code), 'en', { numeric: true })), all, who, lo, hi };
}
