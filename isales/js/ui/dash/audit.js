import { h } from '../dom.js';
import { db, isAdmin, userById } from '../../data/db.js';
import { dt } from './dt.js';
import { dtable } from './table.js';
import { conflictsBlock } from './approvals.js';
import { t, getLang } from '../../i18n.js';
import { fmtDate } from '../../core/date.js';
import { pie } from './pie.js';
import { X } from './strings.js';

const pad = n => String(n).padStart(2, '0');
const dayKey = at => { const d = new Date(at); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const full = at => fmtDate(at, true);
const RANGE_MS = { today: 0, d7: 7, d30: 30 };

/** One readable sentence per log entry ("who did what to which unit, from → to"). */
function sentence(a) {
  const D = dt(), en = getLang() === 'en', d = a.detail || {}, S = D.stOne, U = D.un, T = t();
  const fmtV = (k, v) => k === 'status' ? S[v] : k === 'dims' ? `${v[0]}×${v[1]}` : k === 'loc' ? (db.project.locations.find(l => l.id === v)?.[en ? 'en' : 'ar'] || '—') : k === 'acts' ? v.map(x => T.actNames[x] || x).join('، ') : String(v);
  const nameOf = k => ({ status: en ? 'status' : 'حالة', area: en ? 'area' : 'مساحة', dims: en ? 'dimensions' : 'أبعاد', loc: en ? 'location' : 'موقع', acts: en ? 'activities' : 'نشاطات' })[k] || k;
  if (a.action === 'unit.update' && d.to && d.from) return Object.keys(d.to).map(k => en ? `Changed ${nameOf(k)} of unit ${a.target}: ${fmtV(k, d.from[k])} → ${fmtV(k, d.to[k])}` : `غيّر ${nameOf(k)} الوحدة ${a.target} من ${fmtV(k, d.from[k])} إلى ${fmtV(k, d.to[k])}`).join(' · ');
  if (a.action === 'quote.send') { const n = d.units?.length || 0; return en ? `Sent a quote (${D.au.ch[d.channel === 'mail' ? 'mail' : 'wa']}) for ${n} unit(s): ${a.target}` : `أرسل عرض سعر (${D.au.ch[d.channel === 'mail' ? 'mail' : 'wa']}) لعدد ${n} وحدة: ${a.target}`; }
  if (a.action === 'auth.login') return en ? 'Signed in' : 'سجّل الدخول';
  if (a.action === 'ppm.set') return en ? `Price per m² ${a.target}: ${d.from ?? '—'} → ${d.to ?? '—'}` : `سعر المتر ${a.target}: ${d.from ?? '—'} ← ${d.to ?? '—'}`;
  if (a.action === 'unit.conflict') return en ? `Edit on unit ${a.target} conflicted and went to the manager` : `تعارض في تعديل الوحدة ${a.target} وأُرسل إلى المدير`;
  return (D.au.acts[a.action] || a.action) + (a.target ? ` · ${a.target}` : '');
}

const visibleTo = user => a => isAdmin(user) || a.by === user.id || userById(a.by)?.role === 'rep';
const peopleFor = user => db.users.filter(u => !u.superAdmin || u.id === user.id).filter(u => isAdmin(user) || u.id === user.id || u.role === 'rep');
const sinceOf = r => r === 'all' ? 0 : r === 'today' ? new Date().setHours(0, 0, 0, 0) : Date.now() - RANGE_MS[r] * 864e5;
const rangeChips = (A, get, set, redraw) => ['today', 'd7', 'd30', 'all'].map(k => h('button.pill.sm' + (get() === k ? '.on' : ''), { onclick: () => { set(k); redraw(); } }, A.range[k]));

/** Quote statistics (when quotes were sent, which unit types, locations, floors and units were requested most). Shown on the overview page. */
let qRange = 'd30', qEmp = '';
export function quoteStats({ user, redraw }) {
  const D = dt(), A = D.au, T = t(), en = getLang() === 'en', since = sinceOf(qRange);
  const qs = db.audit.filter(a => visibleTo(user)(a) && a.at >= since && (!qEmp || a.by === qEmp) && a.action === 'quote.send' && a.detail?.units), units = qs.flatMap(q => q.detail.units);
  const tally = fn => { const m = new Map(); for (const u of units) for (const k of fn(u)) if (k) m.set(k, (m.get(k) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
  const byDay = (() => { const m = new Map(); for (const q of qs) m.set(dayKey(q.at), (m.get(dayKey(q.at)) || 0) + 1); return [...m].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 14).reverse(); })();
  const chips = h('div.chips', {}, ...rangeChips(A, () => qRange, k => { qRange = k; }, redraw),
    h('select.dsel.sm', { onchange: e => { qEmp = e.target.value; redraw(); } }, h('option', { value: '' }, A.all), peopleFor(user).map(u => h('option', { value: u.id, selected: u.id === qEmp }, u.name))));
  const PO = { other: X().qt.other, empty: A.noQuotes }, dl = k => { const [y, m, d] = k.split('-').map(Number); return fmtDate(new Date(y, m - 1, d)); };
  return h('div.cpage', {}, h('h4.sech', {}, A.stats), chips,
    h('div.sgrid', {}, h('div.card2', {}, h('h4', {}, A.byDay), pie(byDay.map(([k, n]) => [dl(k), n]), PO)), h('div.card2', {}, h('h4', {}, A.byAct), pie(tally(u => u.acts).map(([k, n]) => [T.actNames[k] || k, n]), PO)),
      h('div.card2', {}, h('h4', {}, A.byLoc), pie(tally(u => [en ? u.locEn : u.locAr]), PO)), h('div.card2', {}, h('h4', {}, A.byFloor), pie(tally(u => [u.floor]).map(([k, n]) => [T.floorNames[k] || k, n]), PO)),
      h('div.card2', {}, h('h4', {}, A.topUnits), pie(tally(u => [u.code]), PO))));
}

/** Employee logs: per-employee activity table and the full movement log. Quote statistics live on the overview page. */
let fRange = 'd30', fEmp = '';
export function auditPanes({ user, redraw }) {
  const D = dt(), A = D.au, en = getLang() === 'en', since = sinceOf(fRange), vis = visibleTo(user);
  const list = () => db.audit.filter(a => vis(a) && a.at >= since && (!fEmp || a.by === fEmp));
  const chips = h('div.chips', {}, ...rangeChips(A, () => fRange, k => { fRange = k; }, redraw),
    h('select.dsel.sm', { onchange: e => { fEmp = e.target.value; redraw(); } }, h('option', { value: '' }, A.all), peopleFor(user).map(u => h('option', { value: u.id, selected: u.id === fEmp }, u.name))));
  const empRows = () => peopleFor(user).map(u => { const mine = db.audit.filter(a => a.by === u.id && a.at >= since); return { id: u.id, name: u.name, n: mine.length, last: mine[0]?.at || 0 }; });
  const perEmp = dtable({ cols: [{ key: 'name', label: A.emp, type: 'ro', w: '14rem' }, { key: 'n', label: en ? 'Actions' : 'عدد الإجراءات', type: 'ro', w: '10rem' }, { key: 'last', label: A.lastAct, type: 'ro', get: r => r.last ? full(r.last) : '—', sort: r => r.last, w: '14rem' }], rows: empRows, onEdit: () => {} });
  const cols = [
    { key: 'at', label: A.time, type: 'ro', get: a => full(a.at), sort: a => a.at, w: '15rem' },
    { key: 'byName', label: A.who, type: 'ro', w: '12rem' },
    { key: 'what', label: A.action, type: 'ro', get: sentence, sort: sentence, w: '48rem' }
  ];
  const moves = dtable({ cols, rows: list, onEdit: () => {}, count: n => String(n) });
  return { chips, perEmp, moves };
}
