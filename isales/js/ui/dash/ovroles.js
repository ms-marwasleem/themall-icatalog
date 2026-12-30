import { h } from '../dom.js';
import { db, isAdmin } from '../../data/db.js';
import { perm } from '../../core/permissions.js';
import { store, tasks, onClients, onTasks, refresh, refreshTasks, temperature, isOverdue, dueTasks } from '../../clients.js';
import { inq, onInquiries, refreshInquiries } from '../../inquiries.js';
import { fmtDate } from '../../core/date.js';
import { X } from './strings.js';
import { N } from './strings2.js';
import { dt } from './dt.js';
import { dtable } from './table.js';
import { pendingFor } from './approvals.js';
import { companyOverview } from './overview.js';
import { funnelCounts, pct } from './conv.js';

const MAX = 6;
/** Overview by role. General manager: company numbers + funnel + approvals + activity. Sales manager: team performance, overdue follow-ups, unanswered requests, unopened quotes. Employee: his own day (tasks, follow-ups, hot clients, quotes, requests, numbers). */
export function overview(ctx) {
  const { user, go } = ctx, O = N().ovr, C = X().cl, D = dt(), admin = isAdmin(user), mgr = user.role === 'manager', nm = id => db.users.find(u => u.id === id)?.name || '—';
  const mine = () => store.list.filter(c => c.uid === user.id);
  const card = (title, items, { tab, empty, count } = {}) => h('div.card2.ovc', {}, h('div.ovh', {}, h('h4', {}, title + (count != null ? ` (${count})` : '')), tab ? h('button.pill.sm', { onclick: () => go(tab) }, O.open + ' ›') : null),
    items.length ? items.slice(0, MAX).map(i => h('div.rec', {}, h('b', {}, i.main), i.sub ? h('span', {}, i.sub) : null, i.tag ? h('em', {}, i.tag) : null)) : h('div.sub.dim', {}, empty || O.none));
  const kpi = (l, v, sub) => h('div.kpi', {}, h('div.kl', {}, l), h('div.kv', {}, h('bdi', {}, String(v))), sub ? h('div.ks', {}, sub) : null);
  const cname = c => c.name || c.phone || '—';
  const funnel = () => { const f = funnelCounts(store.list); return h('div.card2.ovc', {}, h('div.ovh', {}, h('h4', {}, O.funnel), h('button.pill.sm', { onclick: () => go('conv') }, O.open + ' ›')),
    f.all ? h('div.kpis', {}, kpi(N().conv.all, f.all), kpi(N().conv.lead, f.lead, pct(f.lead, f.all)), kpi(N().conv.opp, f.opp, pct(f.opp, f.all)), kpi(N().conv.sold, f.sold, pct(f.sold, f.all)), kpi(N().conv.rateQuote, pct(f.sold, f.opp))) : h('div.sub.dim', {}, O.none)); };
  const approvals = () => { const n = pendingFor(user); return n ? h('button.card2.alert', { onclick: () => go('employees') }, h('b', {}, O.approvals), h('bdi', {}, String(n)), h('i', {}, O.open + ' ›')) : null; };
  const overdue = list => list.filter(isOverdue).sort((a, b) => a.follow - b.follow).map(c => ({ main: cname(c), sub: C.st[c.status] + (admin || mgr ? ' · ' + nm(c.uid) : ''), tag: fmtDate(c.follow) }));
  const unopened = list => list.filter(c => c.last_sent && !c.opens_n).sort((a, b) => b.last_sent - a.last_sent).map(c => ({ main: cname(c), sub: nm(c.uid), tag: fmtDate(c.last_sent) }));
  const requests = () => inq.list.filter(x => x.status === 'new').map(x => ({ main: x.name, sub: x.unit || '', tag: fmtDate(x.created) }));
  const team = () => { const list = store.list, ids = [...new Set(list.map(c => c.uid))], rows = ids.map(id => { const m = list.filter(c => c.uid === id); return { name: nm(id), clients: m.length, offers: m.reduce((a, c) => a + (c.offers || 0), 0), opened: m.filter(c => c.opens_n > 0).length, sold: m.filter(c => c.status === 'sold').length, late: m.filter(isOverdue).length }; }).sort((a, b) => b.sold - a.sold || b.clients - a.clients);
    return h('div.card2.ovc', {}, h('h4', {}, O.perEmp), rows.length ? dtable({ cols: [{ key: 'name', label: N().conv.emp, type: 'ro', w: '14rem' }, { key: 'clients', label: O.clients, type: 'ro', w: '8rem' }, { key: 'offers', label: O.sent, type: 'ro', w: '9rem' }, { key: 'opened', label: O.opened, type: 'ro', w: '9rem' }, { key: 'sold', label: O.sold, type: 'ro', w: '8rem' }, { key: 'late', label: O.overdue, type: 'ro', w: '9rem' }], rows: () => rows, onEdit: () => {}, count: n => String(n), filters: false }) : h('div.sub.dim', {}, O.none)); };
  const recent = () => { const r = db.audit.slice(0, 8).map(a => h('div.rec', {}, h('b', {}, D.au.acts[a.action] || a.action), h('span', {}, `${a.target} · ${a.byName}`), h('em', {}, fmtDate(a.at, true)))); return h('div.card2.ovc', {}, h('h4', {}, O.recent), r.length ? r : h('div.sub.dim', {}, O.none)); };
  const blocks = () => {
    if (admin) return [funnel(), approvals(), card(O.overdue, overdue(store.list), { tab: 'clients', count: overdue(store.list).length }), recent()];
    if (mgr) return [approvals(), team(), card(O.overdue, overdue(store.list), { tab: 'clients', count: overdue(store.list).length }), card(O.unanswered, requests(), { tab: 'inquiries', count: requests().length }), card(O.unopened, unopened(store.list), { tab: 'links', count: unopened(store.list).length }), funnel()];
    const m = mine(), late = overdue(m), todayTasks = dueTasks(user), hot = m.filter(c => temperature(c)?.k === 'hot'), rec = m.filter(c => c.last_sent).sort((a, b) => b.last_sent - a.last_sent);
    return [h('div.kpis', {}, kpi(O.clients, m.length), kpi(O.sent, m.reduce((a, c) => a + (c.offers || 0), 0)), kpi(O.opened, m.filter(c => c.opens_n > 0).length), kpi(O.sold, m.filter(c => c.status === 'sold').length)),
      card(O.myTasks, todayTasks.map(t => ({ main: t.title, sub: t.client_name || '', tag: t.due < Date.now() - 864e5 ? O.late : O.due })), { tab: 'tasks', count: todayTasks.length }),
      card(O.myFollow, late, { tab: 'clients', count: late.length }), card(O.myHot, hot.map(c => ({ main: cname(c), sub: C.st[c.status], tag: '' })), { tab: 'clients', count: hot.length }),
      card(O.myQuotes, rec.map(c => ({ main: cname(c), sub: c.opens_n ? O.times(c.opens_n) : O.notOpened, tag: fmtDate(c.last_sent) })), { tab: 'links' }),
      card(O.myReq, requests(), { tab: 'inquiries', count: requests().length })];
  };
  const live = h('div.ovw'), paint = () => live.replaceChildren(...blocks().filter(Boolean));
  paint(); if (!store.loaded) refresh(); if (!tasks.loaded) refreshTasks(); if (!inq.loaded) refreshInquiries();
  const offs = [onClients(() => det() || paint()), onTasks(() => det() || paint()), onInquiries(() => det() || paint())];
  function det() { if (document.contains(live)) return false; offs.forEach(f => f?.()); return true; }
  const company = perm(user, 'viewOverview') || admin ? companyOverview(ctx) : null;
  return h('div.ovw', {}, live, company);
}
