import { h } from '../dom.js';
import { db, listPriceOf } from '../../data/db.js';
import { dt } from './dt.js';
import { pendingFor } from './approvals.js';
import { t } from '../../i18n.js';
import { fmtDate } from '../../core/date.js';
import { quoteStats } from './audit.js';

const nf = n => Math.round(n).toLocaleString('en-US');
const compact = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : nf(n);
export function overview({ user, go, redraw }) {
  const D = dt(), T = t(), units = Object.values(db.units), cur = db.project.currency[document.documentElement.lang === 'en' ? 'en' : 'ar'];
  const by = s => units.filter(u => u.status === s), sum = l => l.reduce((a, u) => a + listPriceOf(u), 0);
  const card = (label, n, sub, cls) => h('div.kpi' + (cls ? '.' + cls : ''), {}, h('div.kl', {}, label), h('div.kv.num', {}, String(n)), sub ? h('div.ks.num', {}, sub) : null);
  const kpis = h('div.kpis', {}, card(D.ov.units, units.length), ['available', 'reserved', 'sold'].map(s => card(D.st[s], by(s).length, `${compact(sum(by(s)))} ${cur}`, 'st-' + s)));
  const floors = db.project.floors.map(f => { const us = units.filter(u => u.floor === f.code);
    return h('div.frow', {}, h('span', {}, T.floorNames[f.code]), h('div.fchips', {}, ['available', 'reserved', 'sold'].map(s => h('span.fchip.st-' + s, {}, D.st[s] + ' ', h('b.num', {}, String(us.filter(u => u.status === s).length)))))); });
  const pend = pendingFor(user);
  const recent = db.audit.slice(0, 8).map(a => h('div.rec', {}, h('b', {}, D.au.acts[a.action] || a.action), h('span', {}, `${a.target} · ${a.byName}`), h('em.num', {}, fmtDate(a.at, true))));
  return h('div.ovw', {}, kpis, quoteStats({ user, redraw }),
    h('div.card2', {}, h('h4', {}, D.ov.byFloor), floors),
    pend ? h('button.card2.alert', { onclick: () => go('employees') }, h('b', {}, D.ov.pending), h('span.num', {}, String(pend)), h('i', {}, D.ov.open + ' ›')) : null,
    h('div.card2', {}, h('h4', {}, D.ov.recent), recent.length ? recent : h('div.sub', {}, D.none)),
    h('div.sub', {}, `${D.ov.staff}: ${db.users.filter(u => u.active && !u.superAdmin).length}`));
}
