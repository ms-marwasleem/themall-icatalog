import { h } from '../dom.js';
import { perm } from '../../core/permissions.js';
import { db, isAdmin, userById, logClient } from '../../data/db.js';
import { getLang, t } from '../../i18n.js';
import { fmtDate, toInputDate, fromInputDate } from '../../core/date.js';
import { dt, errMsg } from './dt.js';
import { listShares } from '../../sync.js';
import { X } from './strings.js';
import { dtable } from './table.js';
import { norm } from '../../core/text.js';
import { pie } from './pie.js';
import { mkPeriod, bounds, periodFilter } from './period.js';
import { phoneCell, confirmChange } from './phonecell.js';
import { formDlg, ask, notice, toast } from '../dialog.js';
import { whatsappUrl, phoneValid, emailValid } from '../phone.js';
import { xlsx, download } from '../xlsx.js';
import { store, onClients, refresh, loadOlder, searchServer, addClient, editClient, callClient, transferClient, deleteClient, markSeen, clientEvents, serverMode, isOverdue, movedToMe, overdueFor, STATUSES, STATUS_COLOR } from '../../clients.js';

const DAY = 864e5;
let fTab = 'list', CS = mkPeriod('all'), fStatus = '', fEmp = '', fOverdue = false, fUnit = '', sharesCache = [];
const stName = k => ({ available: 'available', reserved: 'reserved', sold: 'sold' }[k] ? t().fst[k] : k || '—');
const stColor = k => ({ reserved: '#E2BC70', sold: '#DE5454', available: '#48C484' }[k] || '#9CA2B2');
const sourceName = id => { const s = (db.project.clientSources || []).find(x => x.id === id); return s ? (s[getLang() === 'en' ? 'en' : 'ar'] || s.ar) : ''; };
const allAllowed = u => perm(u, 'viewClients');

/** Clients: follow-up table for the employee (his own clients; managers and the admin see everyone's; a rep may be allowed to see others'). */
export function clientsPage({ user }) {
  const D = dt(), C = X().cl, S = X().qt, en = getLang() === 'en', root = h('div.cpage', {}, h('div.sub.dim', {}, C.load));
  const manager = isAdmin(user) || user.role === 'manager', all = perm(user, 'viewClients');
  const canEdit = () => true, nm = id => userById(id)?.name || '—';
  const dur = ms => ms == null ? '—' : ms < 36e5 ? `${Math.max(1, Math.round(ms / 6e4))} ${S.min}` : ms < DAY ? `${Math.round(ms / 36e5)} ${S.hr}` : `${Math.round(ms / DAY * 10) / 10} ${S.day}`;
  const toastRes = (r, okMsg) => { if (r.err === 'phoneDup' && r.dup) notice(C.dupTitle, C.dupMsg(r.dup.name || '—', r.dup.owner)); else if (r.err) toast(errMsg(r.err), true); else toast(okMsg || C.saved); return r; };
  const edit = (c, patch) => editClient(user, c, patch).then(r => { toastRes(r); return r; });

  /* ---- dialogs ---- */
  const srcOpts = () => [{ value: '', label: C.none }, ...(db.project.clientSources || []).map(s => ({ value: s.id, label: s[en ? 'en' : 'ar'] || s.ar }))];
  const meetOpts = () => ['', 'office', 'phone'].map(v => ({ value: v, label: C.meetT[v] }));
  const addDlg = () => formDlg(C.newTitle, [{ key: 'name', label: C.name, type: 'text', value: '' }, { key: 'phone', label: C.phone, type: 'text', value: '', dir: 'ltr' }, { key: 'email', label: C.email, type: 'text', value: '', dir: 'ltr' }, { key: 'source', label: C.source, type: 'select', options: srcOpts(), value: '' }, { key: 'meeting', label: C.meet, type: 'select', options: meetOpts(), value: '' }],
    v => { if (!v.name.trim()) return D.errors.nameEmpty; if (!v.phone.trim() && !v.email.trim()) return D.errors.contactEmpty; if (v.phone.trim() && !phoneValid(v.phone)) return D.errors.phoneBad; if (v.email.trim() && !emailValid(v.email.trim())) return D.errors.emailBad; addClient(user, v).then(r => toastRes(r, C.newOk)); }, { okLabel: D.add });
  const transferDlg = c => formDlg(C.transferTitle, [{ key: 'to', label: C.transferTo, type: 'select', options: db.users.filter(u => u.active && !u.superAdmin && u.id !== c.uid).map(u => ({ value: u.id, label: u.name })), value: '' }],
    v => { if (!v.to) return D.errors.nameEmpty; transferClient(user, c, v.to).then(r => toastRes(r, C.transferOk)); }, { okLabel: C.transfer, note: C.transferNote });
  /** The client's dated history, oldest first: what each employee did (calls, notes, status changes, quotes sent), what the client did (opened a quote) and what happened by itself. */
  const history = r => { const E = C.ev, items = r.events.map(e => ({ at: e.at, by: e.by === 'iCATALOG' ? '' : e.by, text: ({ created: () => E.created, call: () => E.call(e.n), note: () => E.note + (e.text ? ': ' + e.text : ''), status: () => E.status(C.st[e.from] || e.from, C.st[e.to] || e.to), auto: () => e.open ? E.autoOpen(C.st[e.to] || e.to) : E.auto(C.st[e.to] || e.to, e.unit), follow: () => E.follow + (e.at2 ? ' · ' + fmtDate(e.at2) : ''), transfer: () => E.transfer(e.from, e.to), meet: () => E.meet + ': ' + (C.meetT[e.to] || ''), unit: () => E.unit(e.code), inq: () => E.inq, unlink: () => E.unlink(e.code, e.from ? C.st[e.from] : '', e.to ? C.st[e.to] : '') })[e.t]?.() || e.t }));
    for (const s of r.shares) { items.push({ at: s.created, by: nm(s.uid), id: s.id, text: E.quote(s.n, s.ch ? S.chs[s.ch] : '') + ' · ' + s.codes.map(k => k + (db.units[k] ? ' (' + stName(db.units[k].status) + ')' : '')).join(' ') }); if (s.first_open) items.push({ at: s.first_open, by: '', text: s.opens > 1 ? E.opened2(s.opens) : E.opened }); }
    return items.sort((a, b) => a.at - b.at); };
  const hcache = new Map(); // client id -> { stamp, r }: the history is fetched once per change, not on every redraw
  const loadHistory = async c => { const h0 = hcache.get(c.id); if (h0 && h0.stamp === c.updated) return h0.r; const r = await clientEvents(c.id); if (r.events) hcache.set(c.id, { stamp: c.updated, r }); return r; };
  /** The full card of one client: data, units of interest, quotes sent and the dated follow-up history with the employee of every step. */
  const clientCard = async c => {
    const box = h('div.ccard', {}, h('div.sub.dim', {}, C.load)); formDlg(c.name || c.phone, [{ key: 'x', type: 'info', label: '', value: box }], null, { cancelLabel: D.close });
    const r = await loadHistory(c); if (!r.events) { box.replaceChildren(h('div.sub.dim', {}, C.fail)); return; }
    const items = history(r), row = (l, v) => h('div.prow2', {}, h('span.dim', {}, l), h('b', {}, v || '—')), codes = unitList(c);
    box.replaceChildren(
      h('div.cc-head', {}, h('span.pill.sm', { style: { '--sc': STATUS_COLOR[c.status] } }, C.st[c.status]), h('span.pill.sm', {}, c.origin === 'catalog' ? 'iCATALOG' : C.viaStaff), sourceName(c.source) ? h('span.pill.sm', {}, sourceName(c.source)) : null),
      row(C.phone, (c.phones || [c.phone]).filter(Boolean).join('، ')), row(C.email, (c.emails || [c.email]).filter(Boolean).join('، ')), row(C.meet, C.meetT[c.meeting || '']), row(C.staffCol, (c.staff || []).map(nm).join('، ')),
      h('h5', {}, C.interest), h('div.uchips', {}, ...(codes.length ? codes.map(k => h('span.uchip', { style: { '--sc': stColor(db.units[k]?.status) } }, k + ' · ' + stName(db.units[k]?.status))) : [h('span.dim', {}, '—')])),
      h('h5', {}, C.quotesSent), ...(r.shares.length ? r.shares.map(sh => h('div.prow2', {}, h('span', {}, fmtDate(sh.created, true) + ' · ' + nm(sh.uid)), h('a.pill.sm', { href: '/s/' + sh.id + '?view=1', target: '_blank', rel: 'noopener' }, sh.codes.join(' ') + ' · ' + C.openQuote))) : [h('div.sub.dim', {}, '—')]),
      h('h5', {}, C.timeline), h('div.tl', {}, ...(items.length ? items.map(i => h('div.tli', {}, h('i'), h('div', {}, h('b', {}, i.text), h('small', {}, fmtDate(i.at, true) + (i.by ? ' · ' + i.by : '')), i.id ? h('a.pill.sm', { href: '/s/' + i.id + '?view=1', target: '_blank', rel: 'noopener' }, C.openQuote) : null))) : [h('div.sub.dim', {}, D.none)])));
  };
  /** "Employee" column: one name, or "more than one employee" with an arrow that opens, under the row, every employee with the dates of what he did. */
  const openStaff = new Set();
  const staffCell = c => { const ids = c.staff || [];
    if (ids.length <= 1) return h('span', {}, ids.length ? nm(ids[0]) : '—');
    const on = openStaff.has(c.id), box = h('div.stf-list', {});
    if (on) loadHistory(c).then(r => { if (!r.events || !box.isConnected) return; const by = new Map(); for (const i of history(r)) { if (!i.by) continue; (by.get(i.by) || by.set(i.by, []).get(i.by)).push(i); }
      box.replaceChildren(...[...by].map(([name, list]) => h('div.stf', {}, h('b', {}, name + ' · ' + C.stfN(list.length)), ...list.map(i => h('small', {}, h('bdi', {}, fmtDate(i.at, true)), ' — ' + i.text))))); });
    return h('div.stf-cell', {}, h('button.stf-btn' + (on ? '.on' : ''), { type: 'button', 'aria-expanded': String(on), onclick: () => { on ? openStaff.delete(c.id) : openStaff.add(c.id); draw(); } }, C.moreStaff, h('i', {}, '▾')), on ? box : null); };
  const sourcesDlg = () => { let list = (db.project.clientSources || []).map(s => ({ ...s }));
    const box = h('div.srcs'), paint = () => box.replaceChildren(...list.map((s, i) => h('div.srow', {}, h('input.numin.sm', { value: s.ar, placeholder: C.source + ' (ar)', onchange: e => { s.ar = e.target.value; } }), h('input.numin.sm', { value: s.en, dir: 'ltr', placeholder: 'English', onchange: e => { s.en = e.target.value; } }), h('button.pill.sm.danger', { onclick: () => { list.splice(i, 1); paint(); } }, D.delete))), h('button.pill.sm', { onclick: () => { list.push({ id: 's' + Math.random().toString(36).slice(2, 7), ar: '', en: '' }); paint(); } }, '+ ' + C.srcAdd)); paint();
    formDlg(C.sources, [{ key: 'x', type: 'info', label: '', value: box }], () => { import('../../data/db.js').then(m => { const r = m.saveClientSources(user, list); r.err ? toast(errMsg(r.err), true) : toast(C.saved); }); }, { okLabel: D.save, note: C.srcIntro }); };
  const rulesDlg = () => { const R = db.project.clientRequired || {}, K = ['name', 'phone', 'source', 'meeting'], L = { name: C.name, phone: C.phone, source: C.source, meeting: C.meet };
    formDlg(C.rules, [{ key: 'req', type: 'checks', label: C.rulesReq, options: K.map(k => ({ value: k, label: L[k] })), value: K.filter(k => R[k]) }], v => { import('../../data/db.js').then(m => { const r = m.saveClientRules(user, v.req); r.err ? toast(errMsg(r.err), true) : toast(C.saved); }); }, { okLabel: D.save, note: C.rulesIntro }); };
  const exportXlsx = rows => { const head = [C.name, C.phone, C.phonesX, C.email, C.emailsX, C.ch, C.status, C.source, C.meet, C.offers, C.units, C.open, C.calls, C.follow, C.unit, C.notes, S.first];
    const data = rows.map(c => [c.name, c.phone, (c.phones || []).slice(1).join(' / '), c.email, (c.emails || []).slice(1).join(' / '), S.chs[c.last_ch || ''], C.st[c.status], sourceName(c.source), C.meetT[c.meeting || ''], c.offers, c.units_n, c.gap == null ? '' : dur(c.gap), c.calls, c.follow ? fmtDate(c.follow) : '', c.unit, c.notes, fmtDate(c.created)]);
    download(xlsx([head, ...data], C.exportName, !en), `clients-${toInputDate(Date.now())}.xlsx`); logClient(user, 'client.export', String(rows.length)); };

  /* ---- table ---- */
  const statusCell = c => { const s = h('select.dsel.dc.stsel', { disabled: !canEdit(c), style: { '--sc': STATUS_COLOR[c.status] }, onchange: e => edit(c, { status: e.target.value }) }, STATUSES.map(k => h('option', { value: k, selected: k === c.status }, C.st[k]))); return s; };
  const unitCell = c => h('select.dsel.dc', { disabled: !canEdit(c), onchange: e => edit(c, { unit: e.target.value }).then(r => !r.err && e.target.value && toast(C.unitHint)) },
    h('option', { value: '' }, C.noUnit), ...(c.sent_codes.length ? [h('optgroup', { label: C.interest }, c.sent_codes.filter(k => db.units[k]).map(k => h('option', { value: k, selected: k === c.unit }, k)))] : []),
    h('optgroup', { label: C.linkUnit }, Object.keys(db.units).filter(k => !c.sent_codes.includes(k)).map(k => h('option', { value: k, selected: k === c.unit }, k))));
  const inDays = n => { const d = new Date(Date.now() + n * DAY); d.setHours(23, 59, 0, 0); return d.getTime(); };
  const followCell = c => h('div.fcell' + (isOverdue(c) ? '.late' : ''), {}, h('input.dc', { type: 'date', disabled: !canEdit(c), value: toInputDate(c.follow), onchange: e => edit(c, { follow: fromInputDate(e.target.value) }) }), isOverdue(c) ? h('b.tag', {}, C.overdueTag) : null,
    isOverdue(c) ? h('div.fquick', {}, h('button.pill.sm', { onclick: () => edit(c, { follow: inDays(1) }) }, C.snoozeDay), h('button.pill.sm', { onclick: () => edit(c, { follow: inDays(7) }) }, C.snoozeWeek), h('button.pill.sm', { onclick: () => edit(c, { follow: null }) }, C.noFollow)) : null);
  const unitList = c => [...new Set([...(c.sent_codes || []), c.unit].filter(Boolean))];
  const cols = [
    { key: 'name', label: C.name, type: 'text', editable: canEdit, w: '13rem', cls: c => c.seen === 0 && c.uid === user.id ? 'moved' : '' },
    { key: 'phone', label: C.phone, type: 'node', sort: c => c.phone || '', ftext: c => (c.phones || [c.phone]).join(' '), w: 'max(24rem,260px)', render: c => phoneCell(c.phone, canEdit(c), async v => { if (v && !phoneValid(v)) { toast(D.errors.phoneBad, true); return false; } if (!await confirmChange('phone', c.name, c.phone, v)) return false; const r = await edit(c, { phone: v }); if (r.err) return false; }) },
    { key: 'phones', label: C.phonesX, type: 'text', get: c => (c.phones || []).slice(1).join('، '), editable: canEdit, ph: C.listHint, dir: 'ltr', w: '16rem' },
    { key: 'email', label: C.email, type: 'text', get: c => c.email || '', editable: canEdit, ph: '—', dir: 'ltr', w: '18rem' },
    { key: 'emails', label: C.emailsX, type: 'text', get: c => (c.emails || []).slice(1).join('، '), editable: canEdit, ph: C.listHint, dir: 'ltr', w: '18rem' },
    { key: 'ch', label: C.ch, type: 'ro', get: c => S.chs[c.last_ch || ''] || '—', fopts: () => ['wa', 'mail', 'other', 'copy'].filter(k => S.chs[k]).map(k => ({ value: k, label: S.chs[k] })), w: '9rem' },
    { key: 'meet', label: C.meet, type: 'select', get: c => c.meeting || '', editable: canEdit, options: meetOpts, w: '9rem' },
    { key: 'origin', label: en ? 'Registered via' : 'قناة التسجيل', type: 'ro', get: c => c.origin === 'catalog' ? 'iCATALOG' : en ? 'iSALES (employee)' : 'iSALES (موظف)', fopts: () => [{ value: 'iCATALOG', label: 'iCATALOG' }, { value: en ? 'iSALES (employee)' : 'iSALES (موظف)', label: en ? 'iSALES (employee)' : 'iSALES (موظف)' }], w: '10rem' },
    { key: 'source', label: C.source, type: 'select', get: c => c.source || '', editable: canEdit, options: srcOpts, w: '10rem' },
    { key: 'unit', label: C.unit, type: 'node', sort: c => c.unit, ftext: c => c.unit || '', render: unitCell, w: '9rem' },
    { key: 'staff', label: C.staffCol, type: 'node', sort: c => (c.staff || []).length, ftext: c => (c.staff || []).map(nm).join(' '), fopts: () => [...new Set(store.list.flatMap(c => c.staff || []))].map(id => ({ value: nm(id), label: nm(id) })), fmatch: (c, f) => (c.staff || []).map(nm).includes(f), w: '14rem', render: staffCell },
    { key: 'offers', label: C.offers, type: 'ro', w: '9rem' },
    { key: 'sent', label: C.sentUnits, type: 'node', sort: c => c.units_n, ftext: c => unitList(c).join(' '), w: '22rem', render: c => h('div.uchips', {}, ...(unitList(c).length ? unitList(c).map(k => h('span.uchip', { style: { '--sc': stColor(db.units[k]?.status) } }, k + ' · ' + stName(db.units[k]?.status))) : [h('span.dim', {}, '—')])) },
    { key: 'gap', label: C.open, type: 'ro', get: c => dur(c.gap), sort: c => c.gap ?? 1e15, w: '9rem' },
    { key: 'calls', label: C.calls, type: 'node', sort: c => c.calls, ftext: c => String(c.calls), w: '12rem', render: c => h('div.ccell', {}, h('b.num', {}, String(c.calls)), canEdit(c) ? h('button.pill.sm', { onclick: () => callClient(user, c).then(r => toastRes(r)) }, C.callBtn) : null) },
    { key: 'status', label: C.clientStatus, type: 'node', sort: c => STATUSES.indexOf(c.status), render: statusCell, fopts: () => STATUSES.map(k => ({ value: k, label: C.st[k] })), fval: c => c.status, ftext: c => C.st[c.status], w: '11rem' },
    { key: 'follow', label: C.follow, type: 'node', sort: c => c.follow || 1e15, ftext: c => c.follow ? fmtDate(c.follow) : '', render: followCell, w: '14rem' },
    { key: 'notes', label: C.notes, type: 'text', editable: canEdit, w: '22rem', ph: '—' },
    { key: 'act', label: C.actions, type: 'node', nofilter: true, w: '30rem', render: c => h('div.acts', {}, c.phone ? h('a.pill.sm', { href: 'tel:' + c.phone }, C.call) : null, c.phone ? h('a.pill.sm.wa', { href: whatsappUrl(c.phone), target: '_blank', rel: 'noopener' }, C.wa) : null,
      h('button.pill.sm', { onclick: () => clientCard(c) }, C.timeline), perm(user, 'transferClients') && (c.uid === user.id || all) ? h('button.pill.sm', { onclick: () => transferDlg(c) }, C.transfer) : null, perm(user, 'deleteClients') ? h('button.pill.sm.danger', { onclick: async () => { if (await ask(C.delTitle, C.delMsg(c.name || c.phone), D.delete)) deleteClient(user, c).then(r => toastRes(r)); } }, C.del) : null) }
  ];
  const onEdit = async (c, col, v) => { if (col.key === 'name' && v.trim() !== (c.name || '') && !await confirmChange('name', c.name || c.phone, c.name, v.trim())) return { err: null }; const k = ({ meet: 'meeting' })[col.key] || col.key; if (k === 'phone' && v.trim() && !phoneValid(v)) return { err: 'phoneBad' }; return edit(c, { [k]: v }).then(r => r.err ? { err: null } : undefined); };

  let table = null, lastSig = '';
  const inRange = c => { const [t0, t1] = bounds(CS); return c.created >= t0 && c.created <= t1; };
  const ranged = () => store.list.filter(inRange);
  const visible = () => ranged().filter(c => (!fUnit || unitList(c).some(k => norm(k) === norm(fUnit))) && (!fStatus || c.status === fStatus) && (!fEmp || (c.senders || []).includes(fEmp)) && (!fOverdue || isOverdue(c)));
  function draw() {
    if (store.error && !store.loaded) { root.replaceChildren(h('div.sub.dim', {}, store.error === 'needServer' || !serverMode() ? C.fail : C.fail)); return; }
    const mine = ranged(), moved = [], late = overdueFor(user), cnt = k => mine.filter(c => c.status === k).length;
    const chips = h('div.chips', {}, h('button.pill.sm' + (!fStatus ? '.on' : ''), { onclick: () => { fStatus = ''; draw(); } }, C.all + ' ' + mine.length),
      ...STATUSES.map(k => h('button.pill.sm.stp' + (fStatus === k ? '.on' : ''), { style: { '--sc': STATUS_COLOR[k] }, onclick: () => { fStatus = fStatus === k ? '' : k; draw(); } }, h('i'), C.st[k] + ' ' + cnt(k))),
      all ? h('select.dsel.sm', { onchange: e => { fEmp = e.target.value; draw(); } }, h('option', { value: '' }, S.all), [...new Set(mine.flatMap(c => c.senders || []))].map(id => h('option', { value: id, selected: id === fEmp }, nm(id)))) : null);
    const sIn = h('input.numin.dt-s', { type: 'search', placeholder: C.searchAll, onchange: async e => { const q = e.target.value.trim(); if (!q) return; const n = await searchServer(q); toast(n < 0 ? C.searchFail : C.found(n), n < 0); if (n > 0) { CS.range = 'all'; fStatus = ''; fEmp = ''; fUnit = ''; draw(); } } });
    const bar = h('div.dt-bar.cbar', {}, h('button.btn.primary.sm', { onclick: addDlg }, '+ ' + C.add), sIn, store.more ? h('button.btn.sm', { onclick: async e => { e.target.disabled = true; await loadOlder(); CS.range = 'all'; draw(); } }, C.loadOlder) : null, perm(user, 'exportData') ? h('button.btn.sm', { onclick: () => exportXlsx(visible()) }, C.export) : null, isAdmin(user) ? h('button.btn.sm', { onclick: sourcesDlg }, C.srcEdit) : null, isAdmin(user) ? h('button.btn.sm', { onclick: rulesDlg }, C.rules) : null);
    const alerts = h('div.calerts', {}, ...[moved.length ? h('div.card2.alert', {}, h('b', {}, C.moved(moved.length)), h('span', {}, moved.map(c => c.name || c.phone).join('، ')), h('button.pill.sm', { onclick: () => Promise.all(moved.map(markSeen)) }, D.ok)) : null,
      late.length ? h('button.pill.sm.odue' + (fOverdue ? '.on' : ''), { 'aria-pressed': String(fOverdue), onclick: () => { fOverdue = !fOverdue; fTab = 'list'; if (fOverdue) { fStatus = ''; fEmp = ''; fUnit = ''; CS.range = 'all'; } draw(); } }, C.overdue(late.length)) : null].filter(Boolean));
    const rows = visible(), uin = h('input.numin.dt-s', { type: 'search', dir: 'ltr', placeholder: C.unitSearch, value: fUnit, onchange: e => { fUnit = e.target.value.trim(); draw(); } }), ucard = fUnit ? unitCard(fUnit) : null;
    if (!table) table = dtable({ cols, rows: visible, onEdit, count: C.count }); else table.refresh();
    const charts = manager ? h('div.sgrid', {}, h('div.card2', {}, h('h4', {}, C.status), pie(STATUSES.map(k => [C.st[k], cnt(k)]), { empty: S.empty })), h('div.card2', {}, h('h4', {}, C.leadSrc), pie(Object.entries(mine.reduce((m, c) => (m[c.source] = (m[c.source] || 0) + 1, m), {})).map(([k, n]) => [sourceName(k) || C.none, n]), { empty: S.empty, other: S.other }))) : null;
    const wrap = table.querySelector('.dt-wrap'), sl = wrap?.scrollLeft || 0, stp = wrap?.scrollTop || 0, sc = root.closest('.adm-body'), ot = sc?.scrollTop || 0;
    const trange = periodFilter(CS, draw);
    const tabs = isAdmin(user) ? h('div.ctabs', {}, h('button.pill' + (fTab === 'list' ? '.on' : ''), { onclick: () => { fTab = 'list'; draw(); } }, C.tabList), h('button.pill' + (fTab === 'stats' ? '.on' : ''), { onclick: () => { fTab = 'stats'; draw(); } }, C.stats)) : null;
    if (!isAdmin(user)) fTab = 'list';
    const listPane = [chips, rows.length || mine.length ? table : h('div.empty', {}, C.empty)];
    root.replaceChildren(...[h('div.sub', {}, C.intro), bar, trange, charts, alerts, tabs, ...(fTab === 'stats' ? [statsBlock(mine)] : [h('div.tabbody', {}, ...listPane)])].filter(Boolean));
    const w2 = table.querySelector('.dt-wrap'); w2.scrollLeft = sl; w2.scrollTop = stp; if (sc) sc.scrollTop = ot;
  }
  /** What the dashboard knows about one unit: its status, who it was reserved/sold to, who set that, who sent it to whom. */
  function unitCard(code) {
    const k = Object.keys(db.units).find(x => norm(x) === norm(code)); if (!k) return h('div.card2', {}, h('div.sub.dim', {}, C.uNoUnit));
    const u = db.units[k], who = store.list.filter(c => c.unit === k && ['reserved', 'sold'].includes(c.status)).map(c => c.name || c.phone);
    const set = (db.audit || []).find(a => a.action === 'unit.update' && a.target === k && ['reserved', 'sold'].includes(a.detail?.to?.status));
    const sh = sharesCache.filter(s => s.codes.includes(k)), senders = [...new Set(sh.map(s => nm(s.uid)))], to = [...new Set(sh.map(s => s.cname || s.cphone).filter(Boolean))];
    const row = (l, v) => h('div.prow2', {}, h('span.dim', {}, l), h('b', {}, v || C.uNone));
    return h('div.card2', {}, h('h4', {}, `${C.uTitle} ${k}`), row(C.uStatus, stName(u.status)), u.status !== 'available' ? row(u.status === 'sold' ? C.uSoldTo : C.uReservedFor, who.join('، ')) : null,
      u.status !== 'available' ? row(C.uClosedBy, set?.byName || (u.updatedBy ? nm(u.updatedBy) : '')) : null, row(C.uSentBy, senders.join('، ')), row(C.uSentTo, to.join('، ')));
  }
  function statsBlock(list) {
    const ids = [...new Set(list.map(c => c.uid))], rows = ids.map(id => { const m = list.filter(c => c.uid === id), sold = m.filter(c => c.status === 'sold'), t = sold.filter(c => c.sold_at).map(c => c.sold_at - c.created);
      return { name: nm(id), n: m.length, res: m.filter(c => c.status === 'reserved').length, sold: sold.length, rate: m.length ? sold.length / m.length : 0, avg: t.length ? t.reduce((a, b) => a + b, 0) / t.length / DAY : null }; }).sort((a, b) => b.rate - a.rate);
    return h('div.cstats', {}, h('h4.sech', {}, C.stats), dtable({ cols: [{ key: 'name', label: C.sEmp, type: 'ro', w: '14rem' }, { key: 'n', label: C.sClients, type: 'ro', w: '8rem' }, { key: 'res', label: C.sReserved, type: 'ro', w: '8rem' }, { key: 'sold', label: C.sSold, type: 'ro', w: '8rem' },
      { key: 'rate', label: C.sRate, type: 'ro', get: r => Math.round(r.rate * 100) + '%', sort: r => r.rate, w: '9rem' }, { key: 'avg', label: C.sAvg, type: 'ro', get: r => r.avg == null ? '—' : (Math.round(r.avg * 10) / 10) + ' ' + C.days, sort: r => r.avg ?? 1e9, w: '12rem' }], rows: () => rows, onEdit: () => {} }));
  }
  try { sharesCache = JSON.parse(localStorage.getItem('isales.shares.v1')) || sharesCache; } catch { /* none */ }
  listShares().then(r => { if (r.shares) { sharesCache = r.shares; try { localStorage.setItem('isales.shares.v1', JSON.stringify(r.shares)); } catch { /* full */ } if (fUnit && store.loaded) draw(); } });
  const off = onClients(() => { if (!document.contains(root)) return off(); const a = document.activeElement; if (root.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return; draw(); });
  if (store.loaded) draw();
  refresh().then(() => { if (!store.loaded) draw(); });
  return root;
}
