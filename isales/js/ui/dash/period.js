import { h } from '../dom.js';
import { db, isAdmin, listPriceOf, locName } from '../../data/db.js';
import { getLang } from '../../i18n.js';
import { listShares } from '../../sync.js';
import { store, refresh, isOverdue } from '../../clients.js';

// One time filter (last week / last month / custom / all + employee) shared by the Overview and the Reports tab.
// All numbers come from data already on the device (unit table, activity log, quotes cache, clients cache), so it works offline.
export const DAY = 864e5;
export const P = { range: 'm', from: '', to: '', emp: '' };
const lg = () => getLang() === 'en' ? 'en' : 'ar';
const L = { ar: { r: { w: 'آخر أسبوع', m: 'آخر شهر', custom: 'فترة مخصصة', all: 'الكل' }, from: 'من', to: 'إلى', emp: 'الموظف', allEmp: 'كل الموظفين', bad: 'تاريخ البداية بعد تاريخ النهاية' },
  en: { r: { w: 'Last week', m: 'Last month', custom: 'Custom', all: 'All' }, from: 'From', to: 'To', emp: 'Employee', allEmp: 'All employees', bad: 'The start date is after the end date' } };
export const PL = () => L[lg()];
export const canSeeTeam = user => isAdmin(user) || user.role === 'manager';

/** Period chips + date inputs (+ employee picker for managers). onChange() redraws the caller. */
export function periodBar(user, onChange) {
  const T = PL(), all = canSeeTeam(user);
  return h('div.chips.pbar', {}, ...['w', 'm', 'custom', 'all'].map(k => h('button.pill.sm' + (P.range === k ? '.on' : ''), { onclick: () => { P.range = k; onChange(); } }, T.r[k])),
    P.range === 'custom' ? [h('label', {}, T.from), h('input.numin.sm', { type: 'date', value: P.from, onchange: e => { P.from = e.target.value; onChange(); } }), h('label', {}, T.to), h('input.numin.sm', { type: 'date', value: P.to, onchange: e => { P.to = e.target.value; onChange(); } })] : null,
    all ? h('select.dsel.sm', { 'aria-label': T.emp, onchange: e => { P.emp = e.target.value; onChange(); } }, h('option', { value: '' }, T.allEmp), db.users.filter(u => !u.superAdmin).map(u => h('option', { value: u.id, selected: u.id === P.emp }, u.name))) : null);
}
export const periodBad = () => P.range === 'custom' && P.from && P.to && P.from > P.to;

const readShares = () => { try { return JSON.parse(localStorage.getItem('isales.shares.v1')) || []; } catch { return []; } };
/** Collects the data for the chosen period + employee filter + role scope (reps only see their own work). */
export async function collect(user, { fresh = true } = {}) {
  const all = canSeeTeam(user), now = Date.now();
  const lo = P.range === 'w' ? now - 7 * DAY : P.range === 'm' ? now - 30 * DAY : P.range === 'custom' && P.from ? new Date(P.from + 'T00:00').getTime() : 0, hi = P.range === 'custom' && P.to ? new Date(P.to + 'T23:59:59').getTime() : Infinity;
  const who = all ? P.emp : user.id, inR = at => at >= lo && at <= hi, mine = id => !who || id === who;
  let shares = readShares(); const r = fresh ? await listShares() : {}; if (r.shares) { shares = r.shares; try { localStorage.setItem('isales.shares.v1', JSON.stringify(shares)); } catch { /* full */ } }
  shares = shares.filter(s => inR(s.created) && mine(s.uid));
  const cs = (fresh ? await refresh().catch(() => store) : store).list || store.list, lateAll = cs.filter(isOverdue).filter(x => !who || (x.senders || []).includes(who));
  const clients = cs.filter(x => inR(x.created || 0) && (!who || (x.senders || []).includes(who)));
  const aud = db.audit.filter(a => inR(a.at) && mine(a.by));
  const ev = { sold: [], reserved: [], all: [] };
  for (const a of aud) { const st = a.action === 'unit.update' && a.detail?.to?.status; if (!st || !['sold', 'reserved', 'available'].includes(st)) continue; const u = db.units[a.target]; if (!u) continue;
    const e = { at: a.at, by: a.by, byName: a.byName, code: a.target, floor: u.floor, loc: locName(u, lg()), op: st, price: listPriceOf(u) }; if (st !== 'available') ev[st].push(e); ev.all.push(e); }
  ev.all = ev.all.filter(e => e.op !== 'available');
  return { shares, clients, late: lateAll, aud, ev, units: Object.values(db.units).sort((a, b) => String(a.code).localeCompare(String(b.code), 'en', { numeric: true })), all, who, lo, hi };
}
