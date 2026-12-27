import { h } from '../dom.js';
import { isAdmin, userById, db } from '../../data/db.js';
import { getLang, t } from '../../i18n.js';
import { fmtDate } from '../../core/date.js';
import { dtable } from './table.js';
import { pie } from './pie.js';
import { X } from './strings.js';
import { listShares, api } from '../../sync.js';
import { editClient } from '../../clients.js';
import { logClient } from '../../data/db.js';
import { toast, notice } from '../dialog.js';
import { phoneValid } from '../phone.js';
import { phoneCell, confirmChange } from './phonecell.js';
import { errMsg } from './dt.js';
import { whatsappUrl } from '../phone.js';

const DAY = 864e5;
let fTab = 'quotes', fFrom = '', fTo = '', fRange = 'd30', fEmp = '', fCard = '', cache = (() => { try { return JSON.parse(localStorage.getItem('isales.shares.v1')); } catch { return null; } })();
const dur = (ms, S) => ms < 36e5 ? `${Math.max(1, Math.round(ms / 6e4))} ${S.min}` : ms < DAY ? `${Math.round(ms / 36e5)} ${S.hr}` : `${Math.round(ms / DAY * 10) / 10} ${S.day}`;
const top = (m, n = 6) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n);

/** Price quotes: statistics of the quotes (client links) the employees sent. An employee sees his own, managers and the admin see everyone's. Cards filter the table. */
export function linksPage({ user }) {
  const S = X().qt, C = X().cl, root = h('div.cpage', {}, h('div.sub.dim', {}, S.load));
  const all = isAdmin(user) || user.role === 'manager', canEdit = () => true;
  const draw = shares => {
    const since = fRange === 'all' ? 0 : fRange === 'custom' ? (fFrom ? new Date(fFrom + 'T00:00').getTime() : 0) : Date.now() - (fRange === 'd7' ? 7 : 30) * DAY, until = fRange === 'custom' && fTo ? new Date(fTo + 'T23:59:59').getTime() : Infinity;
    const list = shares.filter(s => s.created >= since && s.created <= until && (!fEmp || s.uid === fEmp)), nm = id => userById(id)?.name || '—';
    const opened = list.filter(s => s.opens > 0), late = list.filter(s => !s.opens && Date.now() - s.created > 2 * DAY), day1 = opened.filter(s => s.first_open - s.created <= DAY);
    const ck = s => s.client_id || s.cphone || s.cname || '', nClients = a => new Set(a.map(ck).filter(Boolean)).size, unitsSent = list.reduce((n, s) => n + s.n, 0), pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
    const firstGaps = opened.map(s => s.first_open - s.created).filter(x => x >= 0);
    const sentU = new Map(), openU = new Map(); for (const s of list) for (const c of s.codes) { sentU.set(c, (sentU.get(c) || 0) + 1); if (s.opens) openU.set(c, (openU.get(c) || 0) + 1); }
    const chM = new Map(); for (const s of list) { const k = s.ch || ''; const o = chM.get(k) || [0, 0]; o[0]++; if (s.opens) o[1]++; chM.set(k, o); }
    const chips = h('div.chips', {}, ...['all', 'd7', 'd30', 'custom'].map(k => h('button.pill.sm' + (fRange === k ? '.on' : ''), { onclick: () => { fRange = k; draw(cache); } }, S.r[k])),
      fRange === 'custom' ? [h('label', {}, S.r.from), h('input.numin.sm', { type: 'date', value: fFrom, onchange: e => { fFrom = e.target.value; draw(cache); } }), h('label', {}, S.r.to), h('input.numin.sm', { type: 'date', value: fTo, onchange: e => { fTo = e.target.value; draw(cache); } })] : null,
      all ? h('select.dsel.sm', { onchange: e => { fEmp = e.target.value; draw(cache); } }, h('option', { value: '' }, S.all), [...new Set(shares.map(s => s.uid))].map(id => h('option', { value: id, selected: id === fEmp }, nm(id)))) : null);
    // cards: [filter key | '' (no filter), label, value]
    const cards = [['', S.sent, list.length], ['', S.units, unitsSent], ['', S.clients, nClients(list)], ['opened', S.opened, opened.length], ['notOpened', S.notOpened, list.length - opened.length], ['opened', S.rate, pct(opened.length, list.length)], ['late', S.late, late.length], ['day1', S.day1, day1.length], ['', S.avg, firstGaps.length ? dur(firstGaps.reduce((a, b) => a + b, 0) / firstGaps.length, S) : '—']];
    const kpi = ([key, l, v], i) => h('button.kpi.kbtn' + (key && fCard === key ? '.on' : '') + (key ? '' : '.static'), { onclick: key ? () => { fCard = fCard === key ? '' : key; draw(cache); } : null }, h('div.kl', {}, l), h('div.kv.num', {}, String(v)));
    const match = { opened: s => s.opens > 0, notOpened: s => !s.opens, late: s => !s.opens && Date.now() - s.created > 2 * DAY, day1: s => s.opens > 0 && s.first_open - s.created <= DAY }[fCard];
    const rows = match ? list.filter(match) : list;
    const emps = [...new Set(list.map(s => s.uid))].map(id => { const m = list.filter(s => s.uid === id), o = m.filter(s => s.opens); return { id, name: nm(id), sent: m.length, clients: nClients(m), units: m.reduce((n, s) => n + s.n, 0), opened: o.length, rate: m.length ? o.length / m.length : 0, opens: m.reduce((n, s) => n + s.opens, 0), last: Math.max(0, ...m.map(s => s.last_open || 0)) }; }).sort((a, b) => b.sent - a.sent);
    const empTable = all ? dtable({ cols: [{ key: 'name', label: S.emp, type: 'ro', w: '14rem' }, { key: 'sent', label: S.sent, type: 'ro', w: '9rem' }, { key: 'units', label: S.units, type: 'ro', w: '9rem' }, { key: 'clients', label: S.clients, type: 'ro', w: '9rem' }, { key: 'opened', label: S.opened, type: 'ro', w: '9rem' },
      { key: 'rate', label: S.rate, type: 'ro', get: r => pct(r.opened, r.sent), sort: r => r.rate, w: '9rem' }, { key: 'opens', label: S.opens, type: 'ro', w: '9rem' }, { key: 'last', label: S.last, type: 'ro', get: r => fmtDate(r.last, true), sort: r => r.last, w: '15rem' }], rows: () => emps, searchKeys: ['name'], onEdit: () => {}, count: n => String(n) }) : null;
    const cols = [{ key: 'created', label: S.time, type: 'ro', get: s => fmtDate(s.created, true), sort: s => s.created, w: '16rem' },
      ...(all ? [{ key: 'who', label: S.emp, type: 'ro', get: s => nm(s.uid), sort: s => nm(s.uid), w: '12rem' }] : []),
      { key: 'cname', label: S.client, type: 'ro', get: s => s.cname || '', w: '13rem' },
      { key: 'cphone', label: S.phone, type: 'node', sort: s => s.cphone || '', w: '17rem', ftext: s => s.cphone || '', render: s => phoneCell(s.cphone, false, () => false) },
      { key: 'meet', label: S.meet, type: 'ro', get: s => s.meet ? C.meetT[s.meet] : '', w: '10rem' },
      { key: 'codes', label: S.unitsCol, type: 'ro', get: s => s.codes.map(k => k + (db.units[k] ? ' (' + t().fst[db.units[k].status] + ')' : '')).join(' · '), w: '26rem' },
      { key: 'view', label: S.view, type: 'node', nofilter: true, w: '9rem', render: s => h('a.pill.sm', { href: '/s/' + s.id + '?view=1', target: '_blank', rel: 'noopener' }, S.view) }, { key: 'ch', label: S.ch, type: 'ro', get: s => S.chs[s.ch || ''], w: '11rem' },
      { key: 'st', label: S.state, type: 'ro', fopts: () => [{ value: '1', label: '✓ ' + S.open }, { value: '0', label: S.no }], fval: s => s.opens ? '1' : '0', get: s => s.opens ? '✓ ' + S.open : S.no, sort: s => s.opens, w: '10rem' }, { key: 'opens', label: S.opens, type: 'ro', w: '9rem' },
      { key: 'first_open', label: S.first, type: 'ro', get: s => fmtDate(s.first_open, true), sort: s => s.first_open || 0, w: '16rem' }, { key: 'last_open', label: S.last, type: 'ro', get: s => fmtDate(s.last_open, true), sort: s => s.last_open || 0, w: '16rem' }];
    const onEdit = async (s, col, v) => {
      v = String(v ?? '').trim(); if ((s[col.key] || '') === v) return;
      if (col.key === 'cphone' && v && !phoneValid(v)) return { err: 'phoneBad' };
      if (!await confirmChange(col.key === 'cname' ? 'name' : 'phone', s.cname || s.cphone, s[col.key], v)) return { err: null };
      if (col.key === 'cphone' && v && !phoneValid(v)) return { err: 'phoneBad' };
      const patch = { [col.key === 'cname' ? 'name' : 'phone']: v };
      const r = s.client_id ? await editClient(user, { id: s.client_id, name: s.cname, phone: s.cphone }, patch) : await api('/share/' + s.id + '/client', { name: col.key === 'cname' ? v : s.cname || '', phone: col.key === 'cphone' ? v : s.cphone || '' });
      if (r.err === 'phoneDup' && r.dup) { notice(C.dupTitle, C.dupMsg(r.dup.name || '—', r.dup.owner)); return { err: null }; }
      if (r.err || r.status && r.status !== 200) return { err: r.err || 'fail' };
      if (!s.client_id) logClient(user, 'client.update', s.cname || s.cphone || s.id, { patch });
      toast(C.saved); (cache || []).forEach(x => { if (x.id === s.id || (s.client_id && x.client_id === s.client_id)) x[col.key] = v; }); return { err: null };
    };
    const table = dtable({ cols, rows: () => rows, onEdit, count: n => String(n) });
    const pieOpt = { other: S.other, empty: S.empty };
    root.replaceChildren(...[chips,
      h('div.sgrid', {}, h('div.card2', {}, h('h4', {}, S.topSent), pie(top(sentU, 20), pieOpt)), h('div.card2', {}, h('h4', {}, S.topOpened), pie(top(openU, 20), pieOpt)),
        h('div.card2', {}, h('h4', {}, S.byCh), pie([...chM].map(([k, [n, o]]) => [S.chs[k], n, `${n} · ${S.rateOf} ${pct(o, n)}`]), pieOpt))),
      h('div.kpis', {}, cards.map(kpi)),
      all ? h('div.ctabs', {}, h('button.pill' + (fTab === 'quotes' ? '.on' : ''), { onclick: () => { fTab = 'quotes'; draw(cache); } }, S.quotes), h('button.pill' + (fTab === 'emps' ? '.on' : ''), { onclick: () => { fTab = 'emps'; draw(cache); } }, S.byEmp)) : h('h4.sech', {}, S.quotes),
      ...(all && fTab === 'emps' ? [empTable] : [table, fCard ? h('div.fnote', {}, h('span', {}, S.filtered), h('button.pill.sm', { onclick: () => { fCard = ''; draw(cache); } }, S.clearFilter)) : null]), h('div.sub.dim', {}, S.expiry)].filter(Boolean));
  };
  (async () => { if (cache) draw(cache); const r = await listShares(); if (r.shares) { cache = r.shares; try { localStorage.setItem('isales.shares.v1', JSON.stringify(cache)); } catch { /* full */ } draw(cache); } else if (!cache) root.replaceChildren(h('div.sub.dim', {}, S.fail)); })();
  return root;
}
