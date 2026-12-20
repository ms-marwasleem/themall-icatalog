import { h } from '../dom.js';
import { db, listPriceOf } from '../../data/db.js';
import { dt } from './dt.js';
import { pendingFor } from './approvals.js';
import { t } from '../../i18n.js';

const nf = n => Math.round(n).toLocaleString('en-US');
const compact = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : nf(n);
export function overview({ user, go }) {
  const D = dt(), T = t(), units = Object.values(db.units), cur = db.project.currency[document.documentElement.lang === 'en' ? 'en' : 'ar'];
  const by = s => units.filter(u => u.status === s), sum = l => l.reduce((a, u) => a + listPriceOf(u), 0);
  const card = (label, n, sub, cls) => h('div.kpi' + (cls ? '.' + cls : ''), {}, h('div.kl', {}, label), h('div.kv.num', {}, String(n)), sub ? h('div.ks.num', {}, sub) : null);
  const kpis = h('div.kpis', {}, card(D.ov.units, units.length), ['available', 'reserved', 'sold'].map(s => card(D.st[s], by(s).length, `${compact(sum(by(s)))} ${cur}`, 'st-' + s)));
  const floors = db.project.floors.map(f => { const us = units.filter(u => u.floor === f.code), n = us.length || 1;
    return h('div.fbar', {}, h('span', {}, T.floorNames[f.code]), h('div.bar', {}, ['available', 'reserved', 'sold'].map(s => { const c = us.filter(u => u.status === s).length; return c ? h('i.st-' + s, { style: { width: c / n * 100 + '%' } }, String(c)) : null; })), h('span.num', {}, String(us.length))); });
  const pend = pendingFor(user);
  const recent = db.audit.slice(0, 8).map(a => h('div.rec', {}, h('b', {}, D.au.acts[a.action] || a.action), h('span', {}, `${a.target} · ${a.byName}`), h('em.num', {}, new Date(a.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }))));
  return h('div.ovw', {}, kpis,
    h('div.card2', {}, h('h4', {}, D.ov.byFloor), floors),
    pend ? h('button.card2.alert', { onclick: () => go('approvals') }, h('b', {}, D.ov.pending), h('span.num', {}, String(pend)), h('i', {}, D.ov.open + ' ›')) : null,
    h('div.card2', {}, h('h4', {}, D.ov.recent), recent.length ? recent : h('div.sub', {}, D.none)),
    h('div.sub', {}, `${D.ov.staff}: ${db.users.filter(u => u.active).length}`));
}
