import { unitChips, stColor } from './unitchips.js';
import { openQuote } from './quoteview.js';
import { h } from '../dom.js';
import { frame } from './layout.js';
import { perm } from '../../core/permissions.js';
import { isAdmin, userById, db } from '../../data/db.js';
import { getLang, t } from '../../i18n.js';
import { fmtDate } from '../../core/date.js';
import { dtable } from './table.js';
import { pie } from './pie.js';
import { mkPeriod, bounds, periodFilter } from './period.js';
import { X } from './strings.js';
import { listShares, api } from '../../sync.js';
import { editClient } from '../../clients.js';
import { logClient } from '../../data/db.js';
import { toast, notice } from '../dialog.js';
import { phoneValid } from '../phone.js';
import { phoneCell, confirmChange } from './phonecell.js';
import { errMsg, dt } from './dt.js';
import { whatsappUrl } from '../phone.js';

const DAY = 864e5;
let FS = mkPeriod('all'), cache = (() => { try { return JSON.parse(localStorage.getItem('isales.shares.v1')); } catch { return null; } })();
const dur = (ms, S) => ms < 36e5 ? [Math.max(1, Math.round(ms / 6e4)), S.min] : ms < DAY ? [Math.round(ms / 36e5), S.hr] : [Math.round(ms / DAY * 10) / 10, S.day];
const top = (m, n = 6) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n);

/** Price quotes: statistics of the quotes (client links) the employees sent. An employee sees his own, managers and the admin see everyone's.  Statistics (cards, charts, per-employee table) live in the Statistics section only. */
export function linksPage({ user }) {
  const S = X().qt, C = X().cl, root = h('div.cpage', {}, h('div.sub.dim', {}, S.load));
  const all = perm(user, 'viewTeamQuotes'), canEdit = () => true;
  const draw = shares => {
    const [since, until] = bounds(FS);
    const list = shares.filter(s => s.created >= since && s.created <= until), nm = id => userById(id)?.name || '—';
    const ck = s => s.client_id || s.cphone || s.cname || '';
    const chips = periodFilter(FS, () => draw(cache));
    const rows = list;
    const cols = [{ key: 'created', label: S.time, type: 'ro', get: s => fmtDate(s.created, true), sort: s => s.created, w: '16rem' },
      ...(all ? [{ key: 'who', label: S.emp, type: 'ro', get: s => nm(s.uid), sort: s => nm(s.uid), fopts: () => [...new Set(shares.map(x => x.uid))].map(id => ({ value: id, label: nm(id) })), fval: s => s.uid, w: '12rem' }] : []),
      { key: 'cname', label: S.client, type: 'ro', get: s => s.cname || '', w: '13rem' },
      { key: 'cphone', label: S.phone, type: 'node', sort: s => s.cphone || '', w: 'max(29rem,290px)', ftext: s => s.cphone || '', render: s => phoneCell(s.cphone, false, () => false) },
      { key: 'meet', label: S.meet, type: 'ro', enumF: true, get: s => s.meet ? C.meetT[s.meet] : '', w: '10rem' },
      { key: 'codes', label: S.unitsCol, type: 'node', ftext: s => s.codes.join(' '), sort: s => s.codes.length, w: '26rem', render: s => unitChips(s.codes, k => h('span.uchip', { style: { '--sc': stColor(db.units[k]?.status) } }, k + (db.units[k] ? ' (' + t().fst[db.units[k].status] + ')' : ''))) },
      { key: 'view', label: S.view, type: 'node', nofilter: true, w: '9rem', render: s => h('button.pill.sm', { onclick: () => openQuote(s.id) }, S.view) }, { key: 'ch', label: S.ch, type: 'ro', enumF: true, get: s => S.chs[s.ch || ''], w: '11rem' },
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
    root.replaceChildren(...frame(dt().tabs.links, [chips], [table], S.expiry));
  };
  (async () => { if (cache) draw(cache); const r = await listShares(); if (r.shares) { cache = r.shares; try { localStorage.setItem('isales.shares.v1', JSON.stringify(cache)); } catch { /* full */ } draw(cache); } else if (!cache) root.replaceChildren(h('div.sub.dim', {}, S.fail)); })();
  return root;
}
