import { h } from '../dom.js';
import { db, listPriceOf, effStatus, heldByPhase } from '../../data/db.js';
import { X } from './strings.js';
import { dt } from './dt.js';
import { pendingFor } from './approvals.js';
import { t } from '../../i18n.js';
import { fmtDate } from '../../core/date.js';
import { quoteStats } from './audit.js';
import { periodBar, periodBad, collect, canSeeTeam, PL } from './period.js';
import { ST, kpiData, chartCards } from './salescharts.js';

const nf = n => Math.round(n).toLocaleString('en-US');
const compact = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : nf(n);
let selFloor = null, selPhase = '';
export function companyOverview({ user, go, redraw }) {
  const D = dt(), T = t(), PH = X().ph, phs = [...db.project.phases.filter(p => p.open), ...db.project.phases.filter(p => !p.open)];
  if (selPhase && !phs.some(p => p.id === selPhase)) selPhase = '';
  const units = Object.values(db.units).filter(u => !selPhase || u.phase === selPhase), cur = db.project.currency[document.documentElement.lang === 'en' ? 'en' : 'ar'];
  const by = s => units.filter(u => effStatus(u) === s), sum = l => l.reduce((a, u) => a + listPriceOf(u), 0);
  const card = (label, n, sub, cls) => h('div.kpi' + (cls ? '.' + cls : ''), {}, h('div.kl', {}, label), h('div.kv', {}, h('bdi', {}, String(n))), sub ? h('div.ks', {}, sub) : null);
  const heldN = units.filter(heldByPhase).length;
  const ptabs = phs.length ? h('div.ftabs', { role: 'tablist' }, ...[{ id: '', name: PH.all }, ...phs].map(p => h('button.ftab' + (selPhase === p.id ? '.on' : ''), { role: 'tab', 'aria-selected': String(selPhase === p.id), style: p.id && !p.open ? { opacity: .65 } : null, onclick: () => { selPhase = p.id; redraw(); } }, p.name, p.id ? h('small', {}, ' · ' + (p.open ? PH.open : PH.closed)) : null))) : null;
  const kpis = h('div.kpis', {}, card(D.ov.units, units.length), ['available', 'reserved', 'sold'].map(s => card(D.st[s], by(s).length, `${compact(sum(by(s)))} ${cur}` + (s === 'reserved' && heldN ? ` · ${PH.heldN(heldN)}` : ''), 'st-' + s)));
  const fl = db.project.floors;
  if (!fl.some(f => f.code === selFloor)) selFloor = fl[0] && fl[0].code;
  const body = h('div.ftab-body'), tabs = h('div.ftabs', { role: 'tablist' });
  const drawFloors = () => {
    tabs.replaceChildren(...fl.map(f => h('button.ftab' + (f.code === selFloor ? '.on' : ''), { role: 'tab', 'aria-selected': String(f.code === selFloor), onclick: () => { selFloor = f.code; drawFloors(); } }, T.floorNames[f.code])));
    const us = units.filter(u => u.floor === selFloor);
    body.replaceChildren(h('div.fchips.fsum', {}, ['available', 'reserved', 'sold'].map(s => h('span.fchip.st-' + s, {}, D.st[s] + ' ', h('b.num', {}, String(us.filter(u => effStatus(u) === s).length))))),
      h('div.sub', {}, `${D.ov.units}: `, h('bdi', {}, String(us.length))));
  };
  drawFloors();
  const floors = h('div.ftabs-wrap', {}, tabs, h('div.card2.ftab-card', {}, body));
  const pend = pendingFor(user);
  const recent = db.audit.slice(0, 8).map(a => h('div.rec', {}, h('b', {}, D.au.acts[a.action] || a.action), h('span', {}, `${a.target} · ${a.byName}`), h('em', {}, fmtDate(a.at, true))));
  // Sales performance (same period filter as the Reports tab); numbers come from the cached activity log / quotes, so it works offline.
  const perf = h('div.perf', {}), bar = h('div.perf-bar', {});
  const drawPerf = async () => {
    bar.replaceChildren(periodBar(user, drawPerf));
    if (periodBad()) return perf.replaceChildren(h('div.sub.dim', {}, PL().bad));
    const c = await collect(user, { fresh: false });
    perf.replaceChildren(h('div.kpis.perf-k', {}, kpiData(c).map(k => h('div.kpi', {}, h('div.kl', {}, k[0]), h('div.kv', {}, k[1], k[2] ? h('small.ku', {}, ' ' + k[2]) : null)))),
      h('div.perf-c', {}, ...chartCards(c, !canSeeTeam(user))));
  };
  drawPerf();
  return h('div.ovw', {}, h('div.card2.perfc', {}, h('h4', {}, document.documentElement.lang === 'en' ? 'Sales performance' : 'أداء المبيعات'), bar, perf), h('div.ftabs-wrap', {}, ptabs, kpis), floors, quoteStats({ user, redraw }),
    pend ? h('button.card2.alert', { onclick: () => go('employees') }, h('b', {}, D.ov.pending), h('bdi', {}, String(pend)), h('i', {}, D.ov.open + ' ›')) : null,
    h('div.card2', {}, h('h4', {}, D.ov.recent), recent.length ? recent : h('div.sub', {}, D.none)),
    h('div.sub', {}, `${D.ov.staff}: ${db.users.filter(u => u.active && !u.superAdmin).length}`));
}
