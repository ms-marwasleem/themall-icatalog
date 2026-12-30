import { h } from '../dom.js';
import { frame } from './layout.js';
import { db } from '../../data/db.js';
import { store, onClients, refresh, STATUSES, STATUS_COLOR } from '../../clients.js';
import { X } from './strings.js';
import { N } from './strings2.js';
import { pie } from './pie.js';
import { dtable } from './table.js';
import { mkPeriod, bounds, periodFilter } from './period.js';

/** محتملون = لم يصلهم عرض سعر بعد؛ فعليون (فرص بيع) = وصلوا إلى مرحلة عرض السعر وما بعدها (التعاقد منهم). */
export const LEAD = ['new', 'interested'], OPP = ['quoted', 'viewing', 'negotiating', 'reserved', 'sold'];
export const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 + '%' : '—';
export const funnelCounts = list => { const n = k => list.filter(c => c.status === k).length; return { all: list.length, lead: list.filter(c => LEAD.includes(c.status)).length, opp: list.filter(c => OPP.includes(c.status)).length, sold: n('sold'), lost: n('notint'), quoted: list.filter(c => OPP.includes(c.status)).length }; };
let CS = mkPeriod('all');
/** Conversion statistics: prospects vs. sales opportunities, rates, stage funnel and a per-employee table. */
export function convPage({ user }) {
  const T = N().conv, C = X().cl, S = X().qt, root = h('div.cpage');
  const nm = id => db.users.find(u => u.id === id)?.name || '—';
  const draw = () => {
    const [t0, t1] = bounds(CS), list = store.list.filter(c => c.created >= t0 && c.created <= t1), f = funnelCounts(list);
    const kpi = (l, v, sub) => h('div.kpi', {}, h('div.kl', {}, l), h('div.kv', {}, h('bdi', {}, String(v))), sub ? h('div.ks', {}, sub) : null);
    const stages = h('div.card2', {}, h('h4', {}, T.funnel), ...STATUSES.map(k => { const n = list.filter(c => c.status === k).length; return h('div.funrow', {}, h('span.pill.sm.stv', { style: { '--sc': STATUS_COLOR[k] } }, h('i'), C.st[k]), h('div.funbar', {}, h('i', { style: { width: (f.all ? n / f.all * 100 : 0) + '%', background: STATUS_COLOR[k] } })), h('b', {}, String(n))); }));
    const ids = [...new Set(list.map(c => c.uid))], rows = ids.map(id => { const m = list.filter(c => c.uid === id), g = funnelCounts(m); return { name: nm(id), all: g.all, lead: g.lead, opp: g.opp, sold: g.sold, lost: g.lost, rate: pct(g.sold, g.all) }; }).sort((a, b) => b.sold - a.sold || b.all - a.all);
    const table = ids.length > 1 ? h('div.card2', {}, h('h4', {}, T.byEmp), dtable({ cols: [{ key: 'name', label: T.emp, type: 'ro', w: '14rem' }, { key: 'all', label: T.all, type: 'ro', w: '8rem' }, { key: 'lead', label: T.lead, type: 'ro', w: '9rem' }, { key: 'opp', label: T.opp, type: 'ro', w: '9rem' }, { key: 'sold', label: T.sold, type: 'ro', w: '8rem' }, { key: 'lost', label: T.lost, type: 'ro', w: '8rem' }, { key: 'rate', label: T.rateSold, type: 'ro', w: '11rem' }], rows: () => rows, onEdit: () => {}, count: n => String(n) })) : null;
    root.replaceChildren(...frame(N().tab.conv, [h('div.sub', {}, T.intro), periodFilter(CS, draw)], [
      f.all ? h('div.kpis', {}, kpi(T.all, f.all), kpi(T.lead, f.lead, pct(f.lead, f.all)), kpi(T.opp, f.opp, pct(f.opp, f.all)), kpi(T.sold, f.sold, pct(f.sold, f.all)), kpi(T.lost, f.lost, pct(f.lost, f.all)), kpi(T.rateQuote, pct(f.sold, f.opp))) : h('div.empty', {}, T.empty),
      f.all ? h('div.sgrid', {}, stages, h('div.card2', {}, h('h4', {}, T.pie), pie(STATUSES.map(k => [C.st[k], list.filter(c => c.status === k).length]), { empty: S.empty }))) : null, f.all ? table : null]));
  };
  draw(); if (!store.loaded) refresh();
  const off = onClients(() => { if (!document.contains(root)) { off(); return; } draw(); });
  return root;
}
