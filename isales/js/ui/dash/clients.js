import { h } from '../dom.js';
import { frame, tipBox } from './layout.js';
import { actionMenu, rowActions, trashBtn, floatMenu } from './actionmenu.js';
import { icon } from '../icons.js';
import { perm } from '../../core/permissions.js';
import { db, isAdmin, userById, logClient, saveQuoteTpl, saveWaTemplates } from '../../data/db.js';
import { openQuote } from './quoteview.js';
import { DEFAULT_QUOTE } from '../../core/templates.js';
import { getLang, t } from '../../i18n.js';
import { fmtDate, toInputDate, fromInputDate } from '../../core/date.js';
import { dt, errMsg } from './dt.js';
import { listShares } from '../../sync.js';
import { X } from './strings.js';
import { N } from './strings2.js';
import { dtable, penCell } from './table.js';
import { norm } from '../../core/text.js';
import { pie } from './pie.js';
import { mkPeriod, bounds, periodFilter } from './period.js';
import { multiCell, confirmChange } from './phonecell.js';
import { fillTpl as fillTplX, msgMenu } from './msgpick.js';
import { v } from '../palette.js';
import { formDlg, ask, notice, toast, askDelete, modal } from '../dialog.js';
import { whatsappUrl, phoneValid, emailValid, phoneKey } from '../phone.js';
import { xlsx, download } from '../xlsx.js';
import { readTable } from '../xlsxRead.js';
import { taskDlg } from './tasks.js';
import { waList } from '../../core/templates.js';
import { takePreset, onTabReset } from './dashnav.js';
import { alertName, alertDot } from './alerts.js';
import { unitChips, stColor } from './unitchips.js';
import { withCount } from '../../core/format.js';
import { importRows, LOST, temperature, TEMPS, TEMP_COLOR, store, onClients, refresh, loadOlder, searchServer, addClient, editClient, followClient, unfollowClient, transferClient, deleteClient, markSeen, clientEvents, serverMode, isOverdue, movedToMe, overdueFor, STATUSES, STATUS_COLOR } from '../../clients.js';

const DAY = 864e5, openPh = new Set(), addPh = new Set(), openEm = new Set(), addEm = new Set();
let dlgRefresh = null, fView = 'list', fTag = '', fTemp = '', fTab = 'list', CS = mkPeriod('all'), fStatus = '', fKind = '', fEmp = '', fOverdue = false, fUnit = '', sharesCache = [];
/** After the employee taps a call / WhatsApp / e-mail icon: when he comes back to the app we ask «تم التواصل؟» and only then log the follow-up. */
let pendingContact = null;
const askBack = () => { const p = pendingContact; if (!p || Date.now() - p.at < 1500) return; pendingContact = null; p.run(); };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') askBack(); });
window.addEventListener('focus', askBack);
const FU_CH = ['call', 'wa', 'mail', 'meet'], FU_ICON = { call: 'phone', wa: 'whatsapp', mail: 'mail', meet: 'user' };
onTabReset(() => { fView = 'list'; fTag = ''; fTemp = ''; fTab = 'list'; fStatus = ''; fKind = ''; fEmp = ''; fOverdue = false; fUnit = ''; });
const stName = k => ({ available: 'available', reserved: 'reserved', sold: 'sold' }[k] ? t().fst[k] : k || '—');
const sourceName = id => { const s = (db.project.clientSources || []).find(x => x.id === id); return s ? (s[getLang() === 'en' ? 'en' : 'ar'] || s.ar) : ''; };
const allAllowed = u => perm(u, 'viewClients');

/** Clients: follow-up table for the employee (his own clients; managers and the admin see everyone's; a rep may be allowed to see others'). */
const STAGE_KEYS = STATUSES.filter(k => k !== 'new' && k !== 'notint');
/** محتملون = لم يصلهم عرض سعر بعد؛ فعليون (فرص بيع) = وصل إلى عرض سعر أو ما بعده. */
const LEAD = ['new', 'interested'], OPP = ['quoted', 'viewing', 'negotiating', 'reserved', 'sold'];
export function clientsPage({ user }) {
  const D = dt(), C = X().cl, R = X().cr, S = X().qt, en = getLang() === 'en', root = h('div.cpage', {}, h('div.sub.dim', {}, C.load));
  const manager = isAdmin(user) || user.role === 'manager', all = perm(user, 'viewClients');
  const canEdit = () => true, nm = id => userById(id)?.name || '—';
  const dur = ms => ms == null ? '—' : ms < 36e5 ? `${Math.max(1, Math.round(ms / 6e4))} ${S.min}` : ms < DAY ? `${Math.round(ms / 36e5)} ${S.hr}` : `${Math.round(ms / DAY * 10) / 10} ${S.day}`;
  const toastRes = (r, okMsg) => { if (r.err === 'phoneDup' && r.dup) notice(C.dupTitle, C.dupMsg(r.dup.name || '—', r.dup.owner)); else if (r.err) toast(errMsg(r.err), true); else toast(okMsg || C.saved); return r; };
  const edit = (c, patch, action) => editClient(user, c, patch, action).then(r => { toastRes(r); return r; });

  /* ---- dialogs ---- */
  const srcOpts = () => [{ value: '', label: C.none }, ...(db.project.clientSources || []).map(s => ({ value: s.id, label: s[en ? 'en' : 'ar'] || s.ar }))];
  const meetOpts = () => ['', 'office', 'phone'].map(v => ({ value: v, label: C.meetT[v] }));
  const addDlg = () => formDlg(C.newTitle, [{ key: 'name', label: C.name, type: 'text', value: '' }, { key: 'phone', label: C.phone, type: 'text', value: '', dir: 'ltr' }, { key: 'email', label: C.email, type: 'text', value: '', dir: 'ltr' }, { key: 'source', label: C.source, empty: C.emptySource, type: 'select', options: srcOpts(), value: '' }, { key: 'meeting', label: C.meet, type: 'select', options: meetOpts(), value: '' }, { key: 'status', label: R.addStage, type: 'select', options: STAGE_KEYS.map(k => ({ value: k, label: C.st[k] })), value: 'interested' }],
    v => { if (!v.name.trim()) return D.errors.nameEmpty; if (!v.phone.trim() && !v.email.trim()) return D.errors.contactEmpty; if (v.phone.trim() && !phoneValid(v.phone)) return D.errors.phoneBad; if (v.email.trim() && !emailValid(v.email.trim())) return D.errors.emailBad; addClient(user, v).then(r => toastRes(r, C.newOk)); }, { okLabel: D.add });
  const transferDlg = c => formDlg(C.transferTitle, [{ key: 'to', label: C.transferTo, type: 'select', options: db.users.filter(u => u.active && !u.superAdmin && u.id !== c.uid).map(u => ({ value: u.id, label: u.name })), value: '' }],
    v => { if (!v.to) return D.errors.nameEmpty; transferClient(user, c, v.to).then(r => toastRes(r, C.transferOk)); }, { okLabel: C.transfer, note: C.transferNote });
  /** The client's dated history, oldest first: what each employee did (calls, notes, status changes, quotes sent), what the client did (opened a quote) and what happened by itself. */
  const history = r => { const E = C.ev, items = r.events.map(e => ({ at: e.at, by: e.by === 'iCATALOG' ? '' : e.by, fuAt: e.t === 'fu' || e.t === 'call' ? e.at : null, fuCh: e.t === 'call' ? 'call' : e.ch, text: ({ created: () => E.created, call: () => E.call(e.n), fu: () => E.fu(e.ch, e.text), note: () => E.note + (e.text ? ': ' + e.text : ''), status: () => E.status(C.st[e.from] || e.from, C.st[e.to] || e.to) + (e.reason ? ' · ' + R.ev.lostWhy(R.lost[e.reason] || e.reason) + (e.text ? ' — ' + e.text : '') : ''), tags: () => R.ev.tags(e.text), import: () => R.ev.imp, task: () => R.ev.task(e.text), wa: () => R.ev.wa(e.text), auto: () => e.open ? E.autoOpen(C.st[e.to] || e.to) : E.auto(C.st[e.to] || e.to, e.unit), follow: () => E.follow + (e.at2 ? ' · ' + fmtDate(e.at2) : ''), transfer: () => E.transfer(e.from, e.to), meet: () => E.meet + ': ' + (C.meetT[e.to] || ''), unit: () => E.unit(e.code), inq: () => E.inq, unlink: () => E.unlink(e.code, e.from ? C.st[e.from] : '', e.to ? C.st[e.to] : '') })[e.t]?.() || e.t }));
    for (const s of r.shares) { items.push({ at: s.created, by: nm(s.uid), id: s.id, text: E.quote(s.n, s.ch ? S.chs[s.ch] : '') + ' · ' + s.codes.map(k => k + (db.units[k] ? ' (' + stName(db.units[k].status) + ')' : '')).join(' ') }); if (s.first_open) items.push({ at: s.first_open, by: '', text: (s.opens > 1 ? E.opened2(s.opens) : E.opened) + ' · ' + R.after + ' ' + dur(s.first_open - s.created) }); }
    return items.sort((a, b) => a.at - b.at); };
  const hcache = new Map(); // client id -> { stamp, r }: the history is fetched once per change, not on every redraw
  const loadHistory = async c => { const h0 = hcache.get(c.id); if (h0 && h0.stamp === c.updated) return h0.r; const r = await clientEvents(c.id); if (r.events) hcache.set(c.id, { stamp: c.updated, r }); return r; };
  /** The client record as a big pop-up: every field of the table row (same cells, same editing) laid out as a form, with the quotes sent and the dated history beside it (below it on portrait screens). */
  const clientCard = async c0 => {
    const id = c0.id, cur = () => store.list.find(x => x.id === id), side = h('div.ccard', {}, h('div.sub.dim', {}, C.load));
    const form = dtable({ cols, rows: () => [cur()].filter(Boolean), onEdit, filters: false }), pills = c => [h('span.pill.sm', { style: { '--sc': STATUS_COLOR[c.status] } }, C.st[c.status]), h('span.pill.sm', {}, c.origin === 'catalog' ? 'iCATALOG' : C.viaStaff)];
    const title = h('h3', {}, cur()?.name || cur()?.phone || ''), head = h('div.cdlg-head', {}, title, h('div.cc-head', {}, ...pills(cur() || c0)));
    const closeCard = modal([h('div.cdlg', {}, head, h('div.cdlg-body', {}, h('div.cdlg-form', {}, form), side))], () => { dlgRefresh = null; });
    const paintSide = async () => { const c = cur(); if (!c) return; const r = await loadHistory(c); if (!r.events) { side.replaceChildren(h('div.sub.dim', {}, C.fail)); return; }
      const items = history(r);
      side.replaceChildren(
        h('h5', {}, C.quotesSent), ...(r.shares.length ? r.shares.map(sh => h('div.prow2', {}, h('span', {}, fmtDate(sh.created, true) + ' · ' + nm(sh.uid)), h('button.pill.sm', { onclick: () => openQuote(sh.id) }, sh.codes.join(' ') + ' · ' + C.openQuote))) : [h('div.sub.dim', {}, '—')]),
        h('h5', {}, C.timeline), h('div.tl', {}, ...(items.length ? items.map(i => h('div.tli', {}, h('i'), h('div', {}, h('b', {}, i.text), h('small', {}, fmtDate(i.at, true) + (i.by ? ' · ' + i.by : '')), i.id ? h('a.pill.sm', { href: '/s/' + i.id + '?view=1', target: '_blank', rel: 'noopener' }, C.openQuote) : null, i.fuAt && canEdit(c) ? trashBtn({ what: '', title: C.fuDel, msg: C.fuDelMsg, run: async () => { await unfollowClient(user, cur() || c, i.fuAt, i.fuCh); hcache.delete(id); paintSide(); } }) : null))) : [h('div.sub.dim', {}, D.none)]))); };
    dlgRefresh = () => { const c = cur(); if (!c) { closeCard(); return; } if (h0.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return; form.refresh(); title.textContent = c.name || c.phone || ''; head.lastChild.replaceChildren(...pills(c)); paintSide(); };
    const h0 = head.parentNode; paintSide();
  };
  /** "Employee" column: one name, or "more than one employee" with an arrow that opens, under the row, every employee with the dates of what he did. */
  const openStaff = new Set();
  const staffCell = c => { const ids = c.staff || [];
    if (ids.length <= 1) return ids.length ? h('span', {}, nm(ids[0])) : h('span.dim.dempty', {}, C.emptyStaff);
    const on = openStaff.has(c.id), box = h('div.stf-list', {});
    if (on) loadHistory(c).then(r => { if (!r.events || !box.isConnected) return; const by = new Map(); for (const i of history(r)) { if (!i.by) continue; (by.get(i.by) || by.set(i.by, []).get(i.by)).push(i); }
      box.replaceChildren(...[...by].map(([name, list]) => h('div.stf', {}, h('b', {}, name + ' · ' + C.stfN(list.length)), ...list.map(i => h('small', {}, h('bdi', {}, fmtDate(i.at, true)), ' — ' + i.text))))); });
    return h('div.stf-cell', {}, h('button.stf-btn' + (on ? '.on' : ''), { type: 'button', 'aria-expanded': String(on), onclick: () => { on ? openStaff.delete(c.id) : openStaff.add(c.id); draw(); } }, C.moreStaff, h('i', {}, '▾')), on ? box : null); };
  const sourcesDlg = () => { let list = (db.project.clientSources || []).map(s => ({ ...s }));
    const box = h('div.srcs'), paint = () => box.replaceChildren(...list.map((s, i) => h('div.srow', {}, h('input.numin.sm', { value: s.ar, placeholder: C.source + ' (ar)', onchange: e => { s.ar = e.target.value; } }), h('input.numin.sm', { value: s.en, dir: 'ltr', placeholder: 'English', onchange: e => { s.en = e.target.value; } }), h('button.pill.sm.danger', { onclick: async () => { if (!await askDelete(list[i].name || list[i].ar)) return; list.splice(i, 1); paint(); } }, D.delete))), h('button.pill.sm', { onclick: () => { list.push({ id: 's' + Math.random().toString(36).slice(2, 7), ar: '', en: '' }); paint(); } }, '+ ' + C.srcAdd)); paint();
    formDlg(C.sources, [{ key: 'x', type: 'info', label: '', value: box }], () => { import('../../data/db.js').then(m => { const r = m.saveClientSources(user, list); r.err ? toast(errMsg(r.err), true) : toast(C.saved); }); }, { okLabel: D.save, note: C.srcIntro }); };
  const rulesDlg = () => { const R = db.project.clientRequired || {}, K = ['name', 'phone', 'source', 'meeting'], L = { name: C.name, phone: C.phone, source: C.source, meeting: C.meet };
    formDlg(C.rules, [{ key: 'req', type: 'checks', label: C.rulesReq, options: K.map(k => ({ value: k, label: L[k] })), value: K.filter(k => R[k]) }], v => { import('../../data/db.js').then(m => { const r = m.saveClientRules(user, v.req); r.err ? toast(errMsg(r.err), true) : toast(C.saved); }); }, { okLabel: D.save, note: C.rulesIntro }); };
  const exportXlsx = rows => { const head = [C.name, C.phone, C.phonesX, C.email, C.emailsX, C.ch, C.status, R.lostCol, R.tags, C.source, C.meet, C.offers, C.units, C.open, C.calls, C.follow, C.unit, C.notes, S.first];
    const data = rows.map(c => [c.name, c.phone, (c.phones || []).slice(1).join(' / '), c.email, (c.emails || []).slice(1).join(' / '), S.chs[c.last_ch || ''], C.st[c.status], c.status === 'notint' ? R.lost[c.lost] || '' : '', (c.tags || []).join(' / '), sourceName(c.source), C.meetT[c.meeting || ''], c.offers, c.units_n, c.gap == null ? '' : dur(c.gap), c.calls, c.follow ? fmtDate(c.follow) : '', c.unit, c.notes, fmtDate(c.created)]);
    download(xlsx([head, ...data], C.exportName, !en), `clients-${toInputDate(Date.now())}.xlsx`); logClient(user, 'client.export', String(rows.length)); };

  /* ---- table ---- */
  const statusView = c => h('span.pill.sm.stv', { style: { '--sc': STATUS_COLOR[c.status] } }, h('i'), C.st[c.status]);
  const statusCell = c => { if (!canEdit(c)) return statusView(c); return penCell('div', [statusView(c)], () => { const sel = h('select.dsel.dc.stsel', { style: { '--sc': STATUS_COLOR[c.status] } }, STATUSES.map(k => h('option', { value: k, selected: k === c.status }, C.st[k]))); return { node: sel, get: () => sel.value, focus: () => sel.focus() }; }, to => changeStatus(c, to)); };
  /** Move a client to another pipeline stage. A lost client always needs a reason, asked first. */
  function changeStatus(c, to) {
    if (to === c.status) { draw(); return; }
    if (to === 'notint') return lostDlg(c, v => edit(c, { status: 'notint', ...v }, 'client.status').then(draw));
    edit(c, { status: to }, 'client.status').then(draw);
  }
  const lostDlg = (c, onOk) => formDlg(R.lostTitle, [{ key: 'lost', label: R.lostReason, type: 'select', value: c.lost || 'price', options: LOST.map(k => ({ value: k, label: R.lost[k] })) }, { key: 'lostText', label: R.lostNote, type: 'text', value: '' }],
    v => { onOk({ lost: v.lost, lostText: v.lostText.trim() }); }, { okLabel: D.ok, note: R.lostFor(c.name || c.phone) });
  const allTags = () => { const m = new Map(); for (const c of store.list) for (const t of c.tags || []) m.set(t, (m.get(t) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).map(x => x[0]); };
  const tagsDlg = c => { const sug = [...new Set([...R.tagDefaults, ...allTags()])].slice(0, 16), box = h('div.tagpick', {}, h('small', {}, R.tagsPick), h('div.uchips', {}, ...sug.map(t => h('button.pill.sm', { type: 'button', onclick: e => { const inp = e.target.closest('.dlg').querySelector('input.numin'), cur = inp.value.split(/[,،;]+/).map(x => x.trim()).filter(Boolean); if (!cur.includes(t)) cur.push(t); inp.value = cur.join('، '); } }, t))));
    formDlg(R.tagsEdit, [{ key: 'tags', label: R.tags, type: 'text', value: (c.tags || []).join('، '), hint: R.tagsHint }, { key: 'x', type: 'info', label: '', value: box }], v => { edit(c, { tags: v.tags }).then(draw); }, { okLabel: D.save }); };
  const tempPill = c => { const t = temperature(c); return t ? h('span.pill.sm.tp', { style: { '--sc': TEMP_COLOR[t.k] }, title: t.why.map(w => (R.why[w] || w)).join(' · ') + ' (' + t.pts + ')' }, h('i'), R.temp[t.k]) : h('span.dim.dempty', {}, R.tempNone); };
  const tagsCell = c => h('div.tagcell', {}, ...((c.tags || []).length ? c.tags.map(t => h('span.tag', {}, t)) : [h('span.dim.dempty', {}, C.emptyTags)]), canEdit(c) ? h('button.pill.sm', { onclick: () => tagsDlg(c) }, (c.tags || []).length ? '✎' : '+ ' + R.tags) : null);
  /** Ready follow-up WhatsApp messages (admin edits the list); placeholders are filled with the client, the employee, the project and the unit. */
  const fillTpl = (txt, c) => fillTplX(txt, c, user);
  const waDlg = c => { const list = waList(db.users.find(x => x.id === user.id) || user); if (!c.phone) { toast(R.waNoPhone, true); return; } if (!list.length) { toast(D.none, true); return; }
    const ta = h('textarea.numin.ta', { rows: 6 }), sel = h('select.dsel', { onchange: () => { ta.value = fillTpl(list.find(x => x.id === sel.value)?.text || '', c); } }, list.map(x => h('option', { value: x.id }, x.name))); ta.value = fillTpl(list[0].text, c);
    formDlg(R.wa, [{ key: 'a', type: 'info', label: R.waPick, value: sel }, { key: 'b', type: 'info', label: R.waPreview, value: ta }], () => { const txt = ta.value.trim(); if (!txt) return D.errors.nameEmpty; window.open(whatsappUrl(c.phone, txt), '_blank', 'noopener'); markContact(c, 'wa');
      write_wa(c, list.find(x => x.id === sel.value)?.name || ''); }, { okLabel: R.waSend, noFocus: true }); };
  const write_wa = (c, name) => { import('../../sync.js').then(m => m.api(`/client/${c.id}/wa`, { name })).then(() => { logClient(user, 'client.wa', c.name || c.phone, { tpl: name }); refresh(); }); };
  const tplDlg = () => { let list = (db.project.waTemplates || []).map(x => ({ ...x }));
    /* 1) the message sent together with the quote (WhatsApp + e-mail), always first and not deletable; the follow-ups come after it in the order of the client's journey */
    const Tq = N().tp, qt = {}, qbox = h('div.qtpl', {}, h('h4.qtitle', {}, '1 · ' + R.quoteStep), h('div.sub.dim.lines', {}, ...Tq.quoteVars.map(l => h('div', {}, l))),
      ...['wa', 'mail'].map(k => h('div.qk', {}, h('b', {}, k === 'wa' ? Tq.quoteWa : Tq.quoteMail), ...['ar', 'en'].map(l => h('label.f', {}, h('span', {}, Tq.lang[l]), (qt[k + l] = h('textarea.numin.ta', { rows: 5, dir: l === 'ar' ? 'rtl' : 'ltr', placeholder: DEFAULT_QUOTE[l] }, db.project.quoteTpl?.[k]?.[l] || '')))))),
      h('h4.qtitle', {}, R.followStep)); const box = h('div.srcs.tpls'), paint = () => box.replaceChildren(...list.map((x, i) => h('div.trow2', {}, h('input.numin.sm', { value: x.name, placeholder: R.waName, onchange: e => { x.name = e.target.value; } }), h('textarea.numin.ta', { placeholder: R.waText, onchange: e => { x.text = e.target.value; } }, x.text), h('button.pill.sm.danger', { onclick: async () => { if (!await askDelete(list[i].name || list[i].ar)) return; list.splice(i, 1); paint(); } }, D.delete))), h('button.pill.sm', { onclick: () => { list.push({ id: 'w' + Math.random().toString(36).slice(2, 7), name: '', text: '' }); paint(); } }, '+ ' + R.waAdd)); paint();
    formDlg(R.waEdit, [{ key: 'q', type: 'info', label: '', value: qbox }, { key: 'x', type: 'info', label: '', value: box }], () => { for (const k of ['wa', 'mail']) { const r = saveQuoteTpl(user, k, { ar: qt[k + 'ar'].value, en: qt[k + 'en'].value }); if (r.err) return errMsg(r.err); } const r = saveWaTemplates(user, list); if (r.err) return errMsg(r.err); toast(C.saved); }, { okLabel: D.save, note: R.waVars }); };
  /** Import clients from an Excel / CSV file: pick the file, match its columns, the server merges duplicates by number / e-mail. */
  const importDlg = () => { const box = h('div.imp', {}), maps = {}; let table = null, fileRows = [];
    const KEYS = ['name', 'phone', 'email', 'source', 'notes', 'tags', 'status'], RE = { status: /(مرحله|حاله|status|stage)/, name: /(اسم|name|عميل|client)/, phone: /(هاتف|تليفون|موبايل|جوال|محمول|رقم|phone|mobile|tel|cell)/, email: /(بريد|ايميل|email|mail)/, source: /(مصدر|source)/, notes: /(ملاحظ|note|تعليق|comment)/, tags: /(وسم|وسوم|اوسم|تصنيف|tag|label)/ };
    const stageSel = h('select.dsel', { onchange: () => preview() }, STAGE_KEYS.map(k => h('option', { value: k, selected: k === 'interested' }, C.st[k]))), prev = h('div.imp-prev', {});
    const stageKey = v => { const x = norm(String(v ?? '')); if (!x) return ''; const hit = STAGE_KEYS.find(k => norm(C.st[k]) === x || norm(({ interested: 'contacted', quoted: 'quote', viewing: 'viewing', negotiating: 'negotiation', reserved: 'reserved', sold: 'contract' })[k]) === x || norm(k) === x); return hit || (/تواصل|contact/.test(x) ? 'interested' : /عرض|quote/.test(x) ? 'quoted' : /معاين|view/.test(x) ? 'viewing' : /تفاوض|negoti/.test(x) ? 'negotiating' : /حجز|reserv/.test(x) ? 'reserved' : /تعاقد|عقد|sold|contract/.test(x) ? 'sold' : ''); };
    const preview = () => { if (fileRows.length < 2) return; const i = maps.status?.value === '' || !maps.status ? -1 : +maps.status.value, cnt = {}; for (const r of fileRows.slice(1)) { const k = (i >= 0 && stageKey(r[i])) || stageSel.value; cnt[k] = (cnt[k] || 0) + 1; } prev.replaceChildren(h('b', {}, R.importPrev), h('div.uchips', {}, ...STAGE_KEYS.filter(k => cnt[k]).map(k => h('span.uchip', { style: { '--sc': STATUS_COLOR[k] } }, `${C.st[k]} · ${cnt[k]}`)))); };
    const pick = h('input', { type: 'file', accept: '.xlsx,.csv,.txt,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel', onchange: async e => { const f = e.target.files[0]; if (!f) return; try { fileRows = await readTable(f); if (fileRows.length < 2) throw new Error('empty'); } catch { fileRows = []; box.replaceChildren(pick, h('div.lerr', {}, R.importBad)); return; } mapUi(); } });
    const mapUi = () => { const head = fileRows[0], opts = [h('option', { value: '' }, R.importSkip), ...head.map((x, i) => h('option', { value: String(i) }, x || (i + 1)))], used = new Set();
      box.replaceChildren(pick, h('div.sub.dim', {}, R.importRows(fileRows.length - 1)), h('p', {}, R.importMap), ...KEYS.map(k => { const i = head.findIndex((x, j) => !used.has(j) && RE[k].test(norm(String(x)))); if (i >= 0) used.add(i); const sel = maps[k] = h('select.dsel', { onchange: () => preview() }, ...opts.map(o => o.cloneNode(true))); sel.value = i >= 0 ? String(i) : ''; return h('div.prow2', {}, h('span', {}, R.importCols[k]), sel); }), h('div.prow2', {}, h('span', {}, R.importStage), stageSel), h('small.dim', {}, R.importStageHint), prev, h('small.dim', {}, R.importNote)); preview(); };
    box.append(pick);
    formDlg(R.importTitle, [{ key: 'x', type: 'info', label: R.importPick, value: box }], () => { if (fileRows.length < 2) return R.importBad; const ix = Object.fromEntries(KEYS.map(k => [k, maps[k]?.value === '' || !maps[k] ? -1 : +maps[k].value])); if (ix.name < 0 || (ix.phone < 0 && ix.email < 0)) return R.importPhoneReq;
      const fixPh = v => String(v || '').split(/[\/,،;\n]+/).map(x => x.trim()).map(x => /^1\d{9}$/.test(x) ? '0' + x : x).filter(Boolean).join(','), rows = fileRows.slice(1).map(r => ({ name: r[ix.name] || '', phones: ix.phone >= 0 ? fixPh(r[ix.phone]) : '', emails: ix.email >= 0 ? (r[ix.email] || '') : '', source: ix.source >= 0 ? r[ix.source] : '', notes: ix.notes >= 0 ? r[ix.notes] : '', tags: ix.tags >= 0 ? r[ix.tags] : '', status: ix.status >= 0 ? stageKey(r[ix.status]) : '' }));
      const w = h('div.toast', {}, R.importBusy); document.body.append(w);
      importRows(user, rows, undefined, stageSel.value || 'interested').then(r => { w.remove(); if (r.err) notice(R.importTitle, R.importFail); else { CS.range = 'all'; notice(R.importTitle, R.importDone(r.added, r.merged, r.skipped)); draw(); } }); }, { okLabel: R.importRun, noFocus: true }); };

  const unitCell = c => h('select.dsel.dc', { disabled: !canEdit(c), onchange: e => edit(c, { unit: e.target.value }).then(r => !r.err && e.target.value && toast(C.unitHint)) },
    h('option', { value: '' }, C.noUnit), ...(c.sent_codes.length ? [h('optgroup', { label: C.interest }, c.sent_codes.filter(k => db.units[k]).map(k => h('option', { value: k, selected: k === c.unit }, k)))] : []),
    h('optgroup', { label: C.linkUnit }, Object.keys(db.units).filter(k => !c.sent_codes.includes(k)).map(k => h('option', { value: k, selected: k === c.unit }, k))));
  /** Follow-up log: choose the type, optional note, confirm. The toast offers an undo of the entry just added. */
  const logFollow = async (c, ch, text = '') => { const r = await followClient(user, c, ch, text); if (r.err) { toast(errMsg(r.err), true); return; }
    toast(C.fuDone, false, r.at ? { label: D.undo, fn: () => unfollowClient(user, c, r.at, ch).then(draw) } : undefined); draw(); };
  const followDlg = (c, ch0 = 'call') => formDlg(C.fuTitle, [{ key: 'ch', label: C.fuType, type: 'select', value: ch0, options: FU_CH.map(k => ({ value: k, label: C.fuTypes[k] })) }, { key: 'text', label: C.fuNote, type: 'area', value: '' }], v => { logFollow(c, v.ch, v.text.trim()); }, { okLabel: C.fuOk, noFocus: true });
  /** Remember that the employee just left the app to contact this client (call / WhatsApp / e-mail); on return the question «تم التواصل؟» is asked. */
  const markContact = (c, ch) => { pendingContact = { at: Date.now(), run: () => ask(C.fuAskT, C.fuAsk(c.name || c.phone), C.yes, C.no).then(y => { if (y) logFollow(c, ch); }) }; };
  const fuCell = c => { const f = c.fu || { call: c.calls || 0 }, parts = FU_CH.filter(k => f[k]).map(k => h('span.fuc', { title: C.fuTypes[k] }, h('i', { html: icon(FU_ICON[k]) }), h('b', {}, String(f[k]))));
    return h('div.fucell', {}, parts.length ? h('div.fu-n', {}, ...parts) : h('span.dim.dempty', {}, C.emptyFu), c.last_fu ? h('small.dim', {}, C.fuLast + ': ' + fmtDate(c.last_fu)) : null, canEdit(c) ? h('button.pill.sm', { onclick: () => followDlg(c) }, C.callBtn) : null); };
  const inDays = n => { const d = new Date(Date.now() + n * DAY); d.setHours(23, 59, 0, 0); return d.getTime(); };
  const followCell = c => { const late = isOverdue(c), snooze = b => floatMenu(b, [{ label: C.snoozeDay, onclick: () => edit(c, { follow: inDays(1) }) }, { label: C.snoozeWeek, onclick: () => edit(c, { follow: inDays(7) }) }, { label: C.noFollow, onclick: () => edit(c, { follow: null }) }]);
    // the date is plain text (red when overdue); a tap opens the date picker laid invisibly over it; overdue ones carry a small red drop-down with the snooze choices
    return h('div.fcell' + (late ? '.late' : ''), {}, h('label.fdate', {}, c.follow ? h('span', {}, fmtDate(c.follow)) : h('span.dim.dempty', {}, C.emptyFollow), h('input', { type: 'date', disabled: !canEdit(c), value: toInputDate(c.follow), 'aria-label': C.follow, onchange: e => edit(c, { follow: fromInputDate(e.target.value) }) })),
      late && canEdit(c) ? h('button.flate', { type: 'button', onclick: e => snooze(e.currentTarget) }, C.overdueTag, h('i.amenu-car')) : late ? h('span.flate', {}, C.overdueTag) : null); };
  const unitList = c => [...new Set([...(c.sent_codes || []), c.unit].filter(Boolean))];
  const cols = [
    { key: 'name', label: C.name, type: 'text', editable: canEdit, w: '13rem', cls: c => c.seen === 0 && c.uid === user.id ? 'moved' : '' },
    { key: 'phone', label: C.phone, type: 'node', sort: c => c.phone || '', ftext: c => (c.phones || [c.phone]).join(' '), w: 'max(36rem,360px)', render: c => multiCell({ kind: 'phone', id: c.id, main: c.phone, extras: (c.phones || []).slice(1), editable: canEdit(c), open: openPh, adding: addPh, redraw: draw, valid: phoneValid, onContact: ch => markContact(c, ch), onMsg: (k, v, a) => msgMenu(a, { user, client: c, channel: k, value: v, onUse: n => { if (k === 'wa') write_wa(c, n); markContact(c, k === 'mail' ? 'mail' : 'wa'); } }), flags: c.pfl || {}, setFlag: (v, f) => edit(c, { pfl: { [phoneKey(v)]: f } }).then(draw),
      saveMain: async (v, bad) => { if (bad || (v && !phoneValid(v))) { toast(D.errors.phoneBad, true); return false; } if (!await confirmChange('phone', c.name, c.phone, v)) return false; const r = await edit(c, { phone: v }); if (r.err) return false; },
      saveExtras: async list => { const fresh = list.filter(x => !(c.phones || []).includes(x)), pfl = Object.fromEntries(fresh.map(x => [phoneKey(x), 0])); const r = await edit(c, { phones: list, ...(fresh.length ? { pfl } : {}) }); if (r.err) return false; } }) },
    { key: 'email', label: C.email, type: 'node', sort: c => c.email || '', ftext: c => (c.emails || [c.email]).join(' '), w: 'max(46rem,440px)', render: c => multiCell({ kind: 'email', id: c.id, main: c.email, extras: (c.emails || []).slice(1), editable: canEdit(c), open: openEm, adding: addEm, redraw: draw, valid: emailValid, onMsg: (k, v, a) => msgMenu(a, { user, client: c, channel: k, value: v, onUse: () => markContact(c, k === 'mail' ? 'mail' : 'wa') }),
      saveMain: async (v, bad) => { if (bad) { toast(D.errors.emailBad, true); return false; } const r = await edit(c, { email: v }); if (r.err) return false; },
      saveExtras: async list => { const r = await edit(c, { emails: list }); if (r.err) return false; } }) },
    { key: 'ch', label: C.ch, type: 'ro', get: c => c.last_ch ? S.chs[c.last_ch] || '' : '', empty: C.emptyCh, fopts: () => ['wa', 'mail', 'other', 'copy'].filter(k => S.chs[k]).map(k => ({ value: k, label: S.chs[k] })), w: '9rem' },
    { key: 'meet', label: C.meet, empty: C.emptyMeet, type: 'select', get: c => c.meeting || '', editable: canEdit, options: meetOpts, w: '9rem' },
    { key: 'origin', label: en ? 'Tool' : 'الأداة', type: 'ro', get: c => c.origin === 'catalog' ? 'iCATALOG' : en ? 'iSALES' : 'iSALES', fopts: () => [{ value: 'iCATALOG', label: 'iCATALOG' }, { value: en ? 'iSALES' : 'iSALES', label: en ? 'iSALES' : 'iSALES' }], w: '10rem' },
    { key: 'source', label: C.source, type: 'select', get: c => c.source || '', editable: canEdit, options: srcOpts, w: '10rem' },
    { key: 'unit', label: C.unit, type: 'node', sort: c => c.unit, ftext: c => c.unit || '', render: unitCell, w: '9rem' },
    { key: 'staff', label: C.staffCol, type: 'node', sort: c => (c.staff || []).length, ftext: c => (c.staff || []).map(nm).join(' '), fopts: () => [...new Set(store.list.flatMap(c => c.staff || []))].map(id => ({ value: nm(id), label: nm(id) })), fmatch: (c, f) => (c.staff || []).map(nm).includes(f), w: '14rem', render: staffCell },
    { key: 'offers', label: C.offers, type: 'ro', w: '9rem' },
    { key: 'sent', label: C.sentUnits, type: 'node', sort: c => c.units_n, ftext: c => unitList(c).join(' '), w: '20rem', render: c => unitChips(unitList(c), k => h('span.uchip', { style: { '--sc': stColor(db.units[k]?.status) } }, k + ' · ' + stName(db.units[k]?.status)), undefined, C.emptyUnits) },
    { key: 'gap', label: C.open, type: 'ro', get: c => c.gap == null ? '' : dur(c.gap), empty: C.emptyGap, sort: c => c.gap ?? 1e15, w: '9rem' },
    { key: 'calls', label: C.calls, type: 'node', sort: c => c.calls, ftext: c => String(c.calls), w: '16rem', render: fuCell },
    { key: 'tags', label: R.tags, type: 'node', sort: c => (c.tags || []).join(' '), ftext: c => (c.tags || []).join(' '), fopts: () => allTags().map(t => ({ value: t, label: t })), fmatch: (c, f) => (c.tags || []).includes(f), render: tagsCell, w: '16rem' },
    { key: 'lost', label: R.lostCol, type: 'node', sort: c => c.status === 'notint' ? c.lost : '', ftext: c => c.status === 'notint' ? R.lost[c.lost] || '' : '', fopts: () => LOST.map(k => ({ value: R.lost[k], label: R.lost[k] })), fmatch: (c, f) => c.status === 'notint' && R.lost[c.lost] === f, w: '13rem', render: c => c.status === 'notint' ? h('span', {}, R.lost[c.lost] || '—', canEdit(c) ? h('button.pill.sm', { onclick: () => lostDlg(c, v => edit(c, v).then(draw)) }, R.lostFix) : null) : h('span.dim.dempty', {}, C.emptyLost) },
    { key: 'temp', label: R.tempCol, type: 'node', sort: c => temperature(c)?.pts ?? -99, ftext: c => R.temp[temperature(c)?.k] || '', fopts: () => TEMPS.map(k => ({ value: R.temp[k], label: withCount(R.temp[k], ranged().filter(c => temperature(c)?.k === k).length) })), fmatch: (c, f) => R.temp[temperature(c)?.k] === f, w: '9rem', render: c => tempPill(c) },
    { key: 'status', label: C.clientStatus, type: 'node', sort: c => STATUSES.indexOf(c.status), render: statusCell, fopts: () => STATUSES.map(k => ({ value: k, label: withCount(C.st[k], ranged().filter(c => c.status === k).length) })), fval: c => c.status, ftext: c => C.st[c.status], w: '11rem' },
    { key: 'follow', label: C.follow, type: 'node', sort: c => c.follow || 1e15, ftext: c => c.follow ? fmtDate(c.follow) : '', render: followCell, w: '14rem' },
    { key: 'notes', label: C.notes, type: 'text', editable: canEdit, w: '16rem', empty: C.emptyNotes },
    { key: 'act', label: C.actions, type: 'node', nofilter: true, w: '14rem', render: c => rowActions([c.phone && { label: C.call, href: 'tel:' + c.phone, onclick: () => markContact(c, 'call') }, c.phone && { label: R.wa, onclick: () => waDlg(c) }, { label: '+ ' + R.taskAdd, onclick: () => taskDlg(user, { client: c }) }, { label: C.timeline, onclick: () => clientCard(c) }, perm(user, 'transferClients') && (c.uid === user.id || all) && { label: C.transfer, onclick: () => transferDlg(c) }],
      perm(user, 'deleteClients') ? { what: c.name || c.phone, title: C.delTitle, msg: C.delMsg(c.name || c.phone), run: () => deleteClient(user, c).then(r => toastRes(r)) } : null) }
  ];
  // column order (same everywhere): interest right after the name, linked units after the units of interest, fastest open after the quotes, loss before notes, follow-ups before the next follow-up, actions last
  const ORDER = ['name', 'temp', 'phone', 'email', 'ch', 'meet', 'origin', 'source', 'staff', 'offers', 'gap', 'sent', 'unit', 'tags', 'status', 'lost', 'notes', 'calls', 'follow', 'act'];
  cols.sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key));
  const onEdit = async (c, col, v) => { if (col.key === 'name' && v.trim() !== (c.name || '') && !await confirmChange('name', c.name || c.phone, c.name, v.trim())) return { err: null }; const k = ({ meet: 'meeting' })[col.key] || col.key; if (k === 'phone' && v.trim() && !phoneValid(v)) return { err: 'phoneBad' }; return edit(c, { [k]: v }).then(r => r.err ? { err: null } : undefined); };

  let table = null, lastSig = '';
  const inRange = c => { const [t0, t1] = bounds(CS); return c.created >= t0 && c.created <= t1; };
  const ranged = () => store.list.filter(inRange);
  const visible = () => ranged().filter(c => (!fUnit || unitList(c).some(k => norm(k) === norm(fUnit))) && (!fStatus || c.status === fStatus) && (!fKind || (fKind === 'lead' ? LEAD : OPP).includes(c.status)) && (!fTag || (c.tags || []).includes(fTag)) && (!fTemp || temperature(c)?.k === fTemp) && (!fEmp || (c.senders || []).includes(fEmp)) && (!fOverdue || isOverdue(c)));
  function draw() { drawMain(); dlgRefresh?.(); }
  function drawMain() {
    if (store.error && !store.loaded) { root.replaceChildren(h('div.sub.dim', {}, store.error === 'needServer' || !serverMode() ? C.fail : C.fail)); return; }
    const mine = ranged(), moved = movedToMe(user), late = overdueFor(user), cnt = k => mine.filter(c => c.status === k).length;
    /* one compact filter row: stage (with the all / prospects / actual groups), temperature, tag, employee */
    const stageVal = fStatus ? 's:' + fStatus : fKind ? 'k:' + fKind : '', stageSel = h('select.dsel.sm', { 'aria-label': R.stageFilter, onchange: e => { const [t, k] = e.target.value.split(':'); fStatus = t === 's' ? k : ''; fKind = t === 'k' ? k : ''; draw(); } },
      h('option', { value: '', selected: !stageVal }, withCount(C.all, mine.length)),
      h('option', { value: 'k:lead', selected: stageVal === 'k:lead' }, withCount(R.kLead, mine.filter(c => LEAD.includes(c.status)).length)),
      h('option', { value: 'k:opp', selected: stageVal === 'k:opp' }, withCount(R.kOpp, mine.filter(c => OPP.includes(c.status)).length)),
      ...STATUSES.map(k => h('option', { value: 's:' + k, selected: stageVal === 's:' + k }, '\u00A0\u00A0\u00A0' + withCount(C.st[k], cnt(k))))),
      chips = h('div.chips.cfilters', {}, stageSel,
      h('select.dsel.sm', { onchange: e => { fTemp = e.target.value; draw(); } }, h('option', { value: '' }, R.tempAll), TEMPS.map(k => h('option', { value: k, selected: k === fTemp }, R.temp[k]))),
      tipBox([R.tempIntro, ...TEMPS.map(k => h('div', {}, h('b', { style: { color: TEMP_COLOR[k] } }, '● '), R.tempHelp[k]))]),
      allTags().length ? h('select.dsel.sm', { onchange: e => { fTag = e.target.value; draw(); } }, h('option', { value: '' }, R.tagsAll), allTags().map(t => h('option', { value: t, selected: t === fTag }, t))) : null,
      all ? h('select.dsel.sm', { onchange: e => { fEmp = e.target.value; draw(); } }, h('option', { value: '' }, S.all), [...new Set(mine.flatMap(c => c.senders || []))].map(id => h('option', { value: id, selected: id === fEmp }, nm(id)))) : null);
    const bar = h('div.dt-bar.cbar', {}, h('div.vtoggle', {}, h('button.pill.sm' + (fView === 'list' ? '.on' : ''), { onclick: () => { fView = 'list'; fStatus = fKind = fTemp = fTag = fEmp = ''; draw(); } }, R.viewList), h('button.pill.sm' + (fView === 'board' ? '.on' : ''), { onclick: () => { fView = 'board'; draw(); } }, R.viewBoard)), h('div.acts', {}, store.more ? h('button.btn.sm', { onclick: async e => { e.target.disabled = true; await loadOlder(); CS.range = 'all'; draw(); } }, C.loadOlder) : null));
    const menu = actionMenu(C.actions, [perm(user, 'exportData') && { label: C.export, onclick: () => exportXlsx(visible()) }, perm(user, 'importClients') && { label: R.import, onclick: importDlg }, isAdmin(user) && { label: R.waEdit, onclick: tplDlg }, isAdmin(user) && { label: C.srcEdit, onclick: sourcesDlg }, isAdmin(user) && { label: C.rules, onclick: rulesDlg }]), addB = h('button.btn.primary.sm', { onclick: addDlg }, '+ ' + C.add);
    const alerts = h('div.calerts', {}, ...[moved.length ? h('div.card2.alert', {}, h('b', {}, alertName('moved')), alertDot('moved', user), h('span', {}, moved.map(c => c.name || c.phone).join('، ')), h('button.pill.sm', { onclick: () => Promise.all(moved.map(markSeen)) }, D.ok)) : null,
      late.length ? h('button.pill.sm.odue' + (fOverdue ? '.on' : ''), { 'aria-pressed': String(fOverdue), onclick: () => { fOverdue = !fOverdue; fTab = 'list'; if (fOverdue) { fStatus = ''; fEmp = ''; fUnit = ''; CS.range = 'all'; } draw(); } }, alertName('overdue'), alertDot('overdue', user)) : null].filter(Boolean));
    const rows = visible(), uin = h('input.numin.dt-s', { type: 'search', dir: 'ltr', placeholder: C.unitSearch, value: fUnit, onchange: e => { fUnit = e.target.value.trim(); draw(); } }), ucard = fUnit ? unitCard(fUnit) : null;
    if (!table) { table = dtable({ cols, rows: visible, onEdit, count: C.count, initial: takePreset('clients') }); table.querySelector('table.dt').classList.add('rowopen'); table.addEventListener('click', e => { const tr = e.target.closest('tbody tr[data-id]'); if (!tr || e.target.closest('button,a,input,select,textarea,label,.pe,.pen')) return; const c = store.list.find(x => x.id === tr.dataset.id); if (c) clientCard(c); }); } else table.refresh();
    const lostN = mine.filter(c => c.status === 'notint'), charts = manager ? h('div.sgrid', {}, h('div.card2', {}, h('h4', {}, C.status), pie(STATUSES.map(k => [C.st[k], cnt(k)]), { empty: S.empty })), lostN.length ? h('div.card2', {}, h('h4', {}, R.lostPie), pie(LOST.map(k => [R.lost[k], lostN.filter(c => c.lost === k).length]), { empty: S.empty })) : null, h('div.card2', {}, h('h4', {}, C.leadSrc), pie(Object.entries(mine.reduce((m, c) => (m[c.source] = (m[c.source] || 0) + 1, m), {})).map(([k, n]) => [sourceName(k) || C.none, n]), { empty: S.empty, other: S.other }))) : null;
    const wrap = table.querySelector('.dt-wrap'), sl = wrap?.scrollLeft || 0, stp = wrap?.scrollTop || 0, sc = root.closest('.adm-body'), ot = sc?.scrollTop || 0;
    const trange = periodFilter(CS, draw);
    const tabs = isAdmin(user) ? h('div.ctabs', {}, h('button.pill' + (fTab === 'list' ? '.on' : ''), { onclick: () => { fTab = 'list'; draw(); } }, C.tabList), h('button.pill' + (fTab === 'stats' ? '.on' : ''), { onclick: () => { fTab = 'stats'; draw(); } }, C.stats)) : null;
    if (!isAdmin(user)) fTab = 'list';
    const listPane = [bar, fView === 'board' ? chips : null, fView === 'board' ? board(rows) : rows.length || mine.length ? table : h('div.empty', {}, C.empty)];
    root.replaceChildren(...frame(D.tabs.clients, [trange, tabs].filter(Boolean), [fTab === 'stats' ? charts : null, alerts, ...(fTab === 'stats' ? [statsBlock(mine)] : [h('div.tabbody', {}, ...listPane.filter(Boolean))])].filter(Boolean), C.intro + ' ' + R.tempIntro + (fView === 'board' ? ' ' + R.boardHint : ''), [addB, menu]));
    const w2 = table.querySelector('.dt-wrap'); w2.scrollLeft = sl; w2.scrollTop = stp; if (sc) sc.scrollTop = ot;
  }
  /** Pipeline board: one column per stage; drag a card to another column (or use the stage list inside the card on touch screens). */
  const MAXCARD = 80;
  function board(rows) {
    const card = c => { const d = h('div.kcard', { draggable: canEdit(c) ? 'true' : 'false', ondragstart: e => { e.dataTransfer.setData('text/plain', c.id); e.dataTransfer.effectAllowed = 'move'; d.classList.add('drag'); }, ondragend: () => d.classList.remove('drag') },
        h('div.krow', {}, h('b', {}, c.name || c.phone), tempPill(c)),
        c.phone || c.follow ? h('div.krow.sub2', {}, c.phone ? h('small', { dir: 'ltr' }, c.phone) : h('span'), c.follow ? h('span.kfollow', {}, fmtDate(c.follow)) : null) : null,
        h('div.kmeta', {}, c.unit ? h('span.uchip.sm', { style: { '--sc': stColor(db.units[c.unit]?.status) } }, c.unit) : null, c.status === 'notint' && c.lost ? h('span.tag', {}, R.lost[c.lost] || '') : null, ...(c.tags || []).map(t => h('span.tag', {}, t))),
        canEdit(c) ? h('select.dsel.sm.kmove', { 'aria-label': R.moveTo, onchange: e => changeStatus(c, e.target.value) }, STATUSES.map(k => h('option', { value: k, selected: k === c.status }, C.st[k]))) : null,
        h('div.acts', {}, c.phone ? h('a.pill.sm', { href: 'tel:' + c.phone }, C.call) : null, h('button.pill.sm', { onclick: () => clientCard(c) }, C.timeline))); return d; };
    const cols = STATUSES.map(k => { const list = rows.filter(c => c.status === k), col = h('div.kcol', { style: { '--sc': STATUS_COLOR[k] }, ondragover: e => { e.preventDefault(); col.classList.add('over'); }, ondragleave: e => { if (!col.contains(e.relatedTarget)) col.classList.remove('over'); },
        ondrop: e => { e.preventDefault(); col.classList.remove('over'); const c = store.list.find(x => x.id === e.dataTransfer.getData('text/plain')); if (c && canEdit(c)) changeStatus(c, k); } },
        h('div.khead', {}, h('i'), h('b', {}, C.st[k]), h('span.dim', {}, `(${list.length})`)), h('div.kbody', {}, ...(list.length ? list.slice(0, MAXCARD).map(card) : [h('div.sub.dim', {}, R.noCards)]), list.length > MAXCARD ? h('div.sub.dim', {}, '+' + (list.length - MAXCARD)) : null)); return col; });
    return h('div.kboard-wrap', {}, h('div.kboard', {}, ...cols));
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
