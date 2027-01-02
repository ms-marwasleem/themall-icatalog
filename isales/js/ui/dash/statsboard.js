import { currencyWord } from '../../core/currency.js';
import { onTabReset } from './dashnav.js';
import { h } from '../dom.js';
import { db, isAdmin, userById, listPriceOf, unitValue, effStatus } from '../../data/db.js';
import { t, getLang } from '../../i18n.js';
import { store, onClients, refresh, isOverdue, STATUSES, STATUS_COLOR, temperature, TEMPS, TEMP_COLOR } from '../../clients.js';
import { funnelCounts, pct } from './conv.js';
import { pie } from './pie.js';
import { periodFilter, mkPeriod } from './period.js';
import { fmtDate } from '../../core/date.js';
import { listShares } from '../../sync.js';
import { X } from './strings.js';
import { N } from './strings2.js';
import { dt } from './dt.js';
import { dtable } from './table.js';
import { periodBar, periodBad, collect, canSeeTeam, PL, bounds, DAY, P } from './period.js';
import { kpiData, chartCards } from './salescharts.js';
import { quoteStats, QS } from './audit.js';
import { frame, emptyState } from './layout.js';
import { perm } from '../../core/permissions.js';
import { sourceCards, unitRequestsCard, employeeRequestsCard } from './icatstats.js';

/** One layout for every dashboard page: title and period filter sit OUTSIDE, all the information (cards, charts, tables) sits INSIDE one rectangle. */
export const dsec = (title, filter, ...body) => h('div.cpage.dsec', {}, ...frame(title, [filter || null], body));

const nf = n => Math.round(n).toLocaleString('en-US');
const compact = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : nf(n);
const kpiCard = (l, v, sub, cls) => h('div.kpi' + (cls ? '.' + cls : ''), {}, h('div.kl', {}, l), h('div.kv', {}, ...(Array.isArray(v) ? [h('bdi', {}, String(v[0])), h('small.ku', {}, ' ' + v[1])] : [h('bdi', {}, String(v))])), sub ? h('div.ks', {}, sub) : null);

/** First inner tab: sales performance (same period filter as the Reports tab). A rep sees his own numbers only. */
export function perfPage(ctx) {
  const { user, redraw } = ctx, O = N().ovr, bar = h('div.perf-bar', {}), perf = h('div.perf', {}), team = h('div.perf-team', {});
  const drawTeam = () => {
    if (!canSeeTeam(user) && !isAdmin(user)) return;
    const list = store.list, ids = [...new Set(list.map(c => c.uid))], nm = id => userById(id)?.name || '—';
    const rows = ids.map(id => { const m = list.filter(c => c.uid === id); return { name: nm(id), clients: m.length, offers: m.reduce((a, c) => a + (c.offers || 0), 0), opened: m.filter(c => c.opens_n > 0).length, sold: m.filter(c => c.status === 'sold').length, late: m.filter(isOverdue).length }; }).sort((a, b) => b.sold - a.sold || b.clients - a.clients);
    team.replaceChildren(h('h4', {}, O.perEmp), rows.length ? dtable({ cols: [{ key: 'name', label: N().conv.emp, type: 'ro', w: '14rem' }, { key: 'clients', label: O.clients, type: 'ro', w: '8rem' }, { key: 'offers', label: O.sent, type: 'ro', w: '9rem' }, { key: 'opened', label: O.opened, type: 'ro', w: '9rem' }, { key: 'sold', label: O.sold, type: 'ro', w: '8rem' }, { key: 'late', label: O.overdue, type: 'ro', w: '9rem' }], rows: () => rows, onEdit: () => {}, count: n => String(n), filters: false }) : h('div.sub.dim', {}, O.none));
  };
  const draw = async () => {
    bar.replaceChildren(periodBar(user, draw));
    if (periodBad()) return perf.replaceChildren(h('div.sub.dim', {}, PL().bad));
    const c = await collect(user, { fresh: false });
    perf.replaceChildren(h('div.kpis.perf-k', {}, kpiData(c).map(k => h('div.kpi', {}, h('div.kl', {}, k[0]), h('div.kv', {}, h('bdi', {}, k[1]), k[2] ? h('small.ku', {}, ' ' + k[2]) : null)))), h('div.perf-c', {}, ...chartCards(c, !canSeeTeam(user))), employeeRequestsCard(user, () => bounds(P), canSeeTeam(user) ? P.emp : user.id));
  };
  draw(); drawTeam(); if (!store.loaded) refresh();
  const off = onClients(() => { if (!document.contains(team)) return off?.(); drawTeam(); });
  return dsec(N().tab.sperf, bar, perf, team);
}

let mode = 'floors', selFloor = '', selPhase = '';
onTabReset(() => { mode = 'floors'; selFloor = ''; selPhase = ''; });
/** Second inner tab: units sold / reserved / available. Nested tabs: by floors | by launch phases; under each one tab per floor / phase defined in the dashboard data. */
export function unitsStatsPage({ user, redraw }) {
  const D = dt(), T = t(), S = N().ustat, PH = X().ph, en = getLang() === 'en', cur = currencyWord(db.project.currency, en ? 'en' : 'ar');
  const floors = db.project.floors || [], phs = [...db.project.phases.filter(p => p.open), ...db.project.phases.filter(p => !p.open)];
  const all = Object.values(db.units), freeN = all.filter(u => !u.phase).length;
  const items = mode === 'floors' ? floors.map(f => ({ id: f.code, name: T.floorNames[f.code] || f.code, pick: u => u.floor === f.code }))
    : [...phs.map(p => ({ id: p.id, name: p.name, note: p.open ? PH.open : PH.closed, pick: u => u.phase === p.id })), ...(freeN && phs.length ? [{ id: '_none', name: S.noPhase, pick: u => !u.phase }] : [])];
  const keys = items.map(i => i.id), sel = mode === 'floors' ? selFloor : selPhase, id = keys.includes(sel) ? sel : keys[0] ?? '';
  const stats = us => { const by = s => us.filter(u => effStatus(u) === s), sum = l => l.reduce((a, u) => a + unitValue(u), 0), pc = n => us.length ? Math.round(n / us.length * 100) + '%' : '—';
    return h('div.kpis', {}, kpiCard(D.ov.units, us.length), ['available', 'reserved', 'sold'].map(s => kpiCard(D.st[s], by(s).length, `${compact(sum(by(s)))} ${cur} · ${pc(by(s).length)}`, 'st-' + s))); };
  const cur_ = items.find(i => i.id === id), set = v => { if (mode === 'floors') selFloor = v; else selPhase = v; redraw(); };
  const modes = h('div.ctabs', { role: 'tablist' }, ...['floors', 'phases'].map(m => h('button.pill' + (mode === m ? '.on' : ''), { role: 'tab', 'aria-selected': String(mode === m), onclick: () => { mode = m; redraw(); } }, S[m])));
  const tabs = h('div.chips.chipbar', { role: 'tablist' }, ...items.map(i => h('button.pill.sm' + (id === i.id ? '.on' : ''), { role: 'tab', 'aria-selected': String(id === i.id), onclick: () => set(i.id) }, i.name, i.note ? h('small', {}, ' · ' + i.note) : null)));
  const empty = !items.length ? (mode === 'phases' ? emptyState(PH.none, 'phases') : h('div.empty', {}, S.noFloors)) : null;
  // whole project on top (no «all» tab below), then by floors | by phases with one tab per floor / phase
  return h('div.cpage.dsec', {}, h('div.card2.dbox', {}, stats(all)), unitRequestsCard(user), modes, empty ? h('div.ibox', {}, empty) : h('div.ibox', {}, tabs, h('div.ftabbody', {}, stats(all.filter(cur_.pick)))));
}

/** Third inner tab: quote statistics (sent, opened, open rate, … from the shared quotes, then which units / floors / activities were quoted most). */
export function quotesStatsPage(ctx) {
  const { user } = ctx, S = X().qt, extra = h('div.kpis', {}), more = h('div.ibox', {}), box = h('div.kbox', {}, extra, more);
  const readCache = () => { try { return JSON.parse(localStorage.getItem('isales.shares.v1')) || []; } catch { return []; } };
  const paint = shares => {
    const [since, until] = bounds(QS), all = perm(user, 'viewTeamQuotes') || isAdmin(user);
    const list = shares.filter(s => (all || s.uid === user.id) && s.created >= since && s.created <= until && (!QS.emp || s.uid === QS.emp));
    const opened = list.filter(s => s.opens > 0), late = list.filter(s => !s.opens && Date.now() - s.created > 2 * DAY), day1 = opened.filter(s => s.first_open - s.created <= DAY);
    const ck = s => s.client_id || s.cphone || s.cname || '', pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—', gaps = opened.map(s => s.first_open - s.created).filter(x => x >= 0);
    const top = (m, n = 20) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n), sentU = new Map(), openU = new Map(), chM = new Map();
    for (const s of list) { for (const c of s.codes || []) { sentU.set(c, (sentU.get(c) || 0) + 1); if (s.opens) openU.set(c, (openU.get(c) || 0) + 1); } const k = s.ch || '', o = chM.get(k) || [0, 0]; o[0]++; if (s.opens) o[1]++; chM.set(k, o); }
    const po = { other: S.other, empty: S.empty };
    const emps = [...new Set(list.map(s => s.uid))].map(id => { const m = list.filter(s => s.uid === id), o = m.filter(s => s.opens); return { name: userById(id)?.name || '—', sent: m.length, clients: new Set(m.map(ck).filter(Boolean)).size, units: m.reduce((n, s) => n + s.n, 0), opened: o.length, rate: m.length ? o.length / m.length : 0, opens: m.reduce((n, s) => n + s.opens, 0), last: Math.max(0, ...m.map(s => s.last_open || 0)) }; }).sort((a, b) => b.sent - a.sent);
    const empTable = all ? h('div.card2', {}, h('h4', {}, S.byEmp), dtable({ cols: [{ key: 'name', label: S.emp, type: 'ro', w: '14rem' }, { key: 'sent', label: S.sent, type: 'ro', w: '9rem' }, { key: 'units', label: S.units, type: 'ro', w: '9rem' }, { key: 'clients', label: S.clients, type: 'ro', w: '9rem' }, { key: 'opened', label: S.opened, type: 'ro', w: '9rem' }, { key: 'rate', label: S.rate, type: 'ro', get: r => pct(r.opened, r.sent), sort: r => r.rate, w: '9rem' }, { key: 'opens', label: S.opens, type: 'ro', w: '9rem' }, { key: 'last', label: S.last, type: 'ro', get: r => r.last ? fmtDate(r.last, true) : '—', sort: r => r.last, w: '15rem' }], rows: () => emps, searchKeys: ['name'], onEdit: () => {}, count: n => String(n) })) : null;
    more.replaceChildren(h('div.sgrid', {}, h('div.card2', {}, h('h4', {}, S.topSent), pie(top(sentU), po)), h('div.card2', {}, h('h4', {}, S.topOpened), pie(top(openU), po)), h('div.card2', {}, h('h4', {}, S.byCh), pie([...chM].map(([k, [n]]) => [S.chs[k], n]), po))), empTable);
    const dur = ms => ms < 36e5 ? [Math.max(1, Math.round(ms / 6e4)), S.min] : ms < DAY ? [Math.round(ms / 36e5), S.hr] : [Math.round(ms / DAY * 10) / 10, S.day];
    extra.replaceChildren(...[[S.sent, list.length], [S.units, list.reduce((n, s) => n + s.n, 0)], [S.clients, new Set(list.map(ck).filter(Boolean)).size], [S.opened, opened.length], [S.notOpened, list.length - opened.length], [S.rate, pct(opened.length, list.length)], [S.late, late.length], [S.day1, day1.length], [S.avg, gaps.length ? dur(gaps.reduce((a, b) => a + b, 0) / gaps.length) : '—']].map(([l, v]) => kpiCard(l, v)));
  };
  paint(readCache());
  (async () => { const r = await listShares(); if (r.shares && document.contains(box)) { try { localStorage.setItem('isales.shares.v1', JSON.stringify(r.shares)); } catch { /* full */ } paint(r.shares); } })();
  return quoteStats({ user, redraw: ctx.redraw, lead: box, title: N().tab.squotes });
}

const CSP = mkPeriod('all');
/** Fourth inner tab: clients. Stage funnel, conversion between stages, prospects vs. real opportunities, interest levels and overdue follow-ups. A rep sees his own clients only. */
export function clientsStatsPage({ user, go }) {
  const T = N().conv, C = X().cl, Q = N().cst, S = X().qt, root = h('div.cpage.dsec'), wide = isAdmin(user) || canSeeTeam(user) || user.role === 'manager';
  const nm = id => userById(id)?.name || '—', kpi = (l, v, sub) => kpiCard(l, v, sub);
  const draw = () => {
    const [t0, t1] = bounds(CSP), list = store.list.filter(c => c.created >= t0 && c.created <= t1 && (wide ? !CSP.emp || c.uid === CSP.emp : c.uid === user.id)), f = funnelCounts(list);
    const filter = periodFilter(CSP, draw, { emps: wide ? db.users.filter(u => !u.superAdmin) : null });
    if (!f.all) return root.replaceChildren(...frame(N().tab.sclients, [filter], [h('div.empty', {}, store.loaded ? T.empty : Q.load)]));
    const n = k => list.filter(c => c.status === k).length, idx = k => STATUSES.indexOf(k), active = STATUSES.filter(k => k !== 'notint');
    const reached = k => list.filter(c => c.status !== 'notint' && idx(c.status) >= idx(k)).length;
    const late = list.filter(isOverdue).sort((a, b) => a.follow - b.follow), temps = TEMPS.map(k => [X().cr.temp[k], list.filter(c => temperature(c)?.k === k).length]);
    const stages = h('div.card2', {}, h('h4', {}, T.funnel), ...STATUSES.map(k => h('div.funrow', {}, h('span.pill.sm.stv', { style: { '--sc': STATUS_COLOR[k] } }, h('i'), C.st[k]), h('div.funbar', {}, h('i', { style: { width: n(k) / f.all * 100 + '%', background: STATUS_COLOR[k] } })), h('b', {}, String(n(k))))));
    const steps = h('div.card2', {}, h('h4', {}, Q.steps), ...active.slice(1).map((k, i) => h('div.funrow', {}, h('span.sub', {}, `${C.st[active[i]]} ← ${C.st[k]}`), h('div.funbar', {}, h('i', { style: { width: (reached(active[i]) ? reached(k) / reached(active[i]) * 100 : 0) + '%', background: STATUS_COLOR[k] } })), h('b', {}, pct(reached(k), reached(active[i]))))));
    const split = h('div.card2', {}, h('h4', {}, Q.split), pie([[T.lead, f.lead], [T.opp, f.opp], [T.lost, f.lost]], { empty: S.empty }));
    const lateCard = h('div.card2', {}, h('h4', {}, `${Q.late} (${late.length})`), late.length ? late.slice(0, 6).map(c => h('div.rec', {}, h('b', {}, c.name || c.phone || '—'), h('span', {}, C.st[c.status] + (wide ? ' · ' + nm(c.uid) : '')), h('em', {}, fmtDate(c.follow)))) : h('div.sub.dim', {}, Q.noLate),
      late.length ? h('button.pill.sm', { onclick: () => go('clients') }, Q.openCrm + ' ›') : null);
    root.replaceChildren(...frame(N().tab.sclients, [filter], [h('div.kpis', {}, kpi(T.all, f.all), kpi(T.lead, f.lead, pct(f.lead, f.all)), kpi(T.opp, f.opp, pct(f.opp, f.all)), kpi(T.sold, f.sold, pct(f.sold, f.all)), kpi(T.lost, f.lost, pct(f.lost, f.all)), kpi(T.rateQuote, pct(f.sold, f.opp)), kpi(Q.late, late.length)),
      h('div.sgrid', {}, stages, steps, split, h('div.card2', {}, h('h4', {}, Q.temp), pie(temps, { empty: S.empty })), ...sourceCards(list)), lateCard]));
  };
  draw(); if (!store.loaded) refresh();
  const off = onClients(() => { if (!document.contains(root)) return off?.(); draw(); });
  return root;
}
