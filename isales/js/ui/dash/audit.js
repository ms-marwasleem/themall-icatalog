import { h } from '../dom.js';
import { db, isAdmin, userById } from '../../data/db.js';
import { dt } from './dt.js';
import { dtable } from './table.js';
import { conflictsBlock } from './approvals.js';
import { t, getLang } from '../../i18n.js';
import { fmtDate } from '../../core/date.js';
import { pie } from './pie.js';
import { X } from './strings.js';
import { saleText } from './sale.js';
import { mkPeriod, bounds, periodFilter } from './period.js';

const pad = n => String(n).padStart(2, '0');
const dayKey = at => { const d = new Date(at); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const full = at => fmtDate(at, true);

/** One readable sentence per log entry ("who did what to which unit, from → to"). */
function sentence(a) {
  const D = dt(), en = getLang() === 'en', d = a.detail || {}, S = D.stOne, U = D.un, T = t();
  const fmtV = (k, v) => k === 'sale' ? (v ? saleText(v, en ? 'en' : 'ar') : '—') : k === 'status' ? S[v] : k === 'dims' ? `${v[0]}×${v[1]}` : k === 'loc' ? (db.project.locations.find(l => l.id === v)?.[en ? 'en' : 'ar'] || '—') : k === 'acts' ? v.map(x => T.actNames[x] || x).join('، ') : String(v);
  const nameOf = k => ({ status: en ? 'status' : 'حالة', area: en ? 'area' : 'مساحة', dims: en ? 'dimensions' : 'أبعاد', loc: en ? 'location' : 'موقع', acts: en ? 'activities' : 'نشاطات', sale: en ? 'sale details' : 'بيانات البيع' })[k] || k;
  if (a.action === 'unit.update' && d.to && d.from) return Object.keys(d.to).map(k => en ? `Changed ${nameOf(k)} of unit ${a.target}: ${fmtV(k, d.from[k])} → ${fmtV(k, d.to[k])}` : `غيّر ${nameOf(k)} الوحدة ${a.target} من ${fmtV(k, d.from[k])} إلى ${fmtV(k, d.to[k])}`).join(' · ');
  if (a.action === 'quote.send') { const n = d.units?.length || 0; return en ? `Sent a quote (${D.au.ch[d.channel === 'mail' ? 'mail' : 'wa']}) for ${n} unit(s): ${a.target}` : `أرسل عرض سعر (${D.au.ch[d.channel === 'mail' ? 'mail' : 'wa']}) لعدد ${n} وحدة: ${a.target}`; }
  if (a.action === 'auth.login') return en ? 'Signed in' : 'سجّل الدخول';
  if (a.action === 'ppm.set') return en ? `Price per m² ${a.target}: ${d.from ?? '—'} → ${d.to ?? '—'}` : `سعر المتر ${a.target}: ${d.from ?? '—'} ← ${d.to ?? '—'}`;
  if (a.action === 'unit.conflict') return en ? `Edit on unit ${a.target} conflicted and went to the manager` : `تعارض في تعديل الوحدة ${a.target} وأُرسل إلى المدير`;
  return (D.au.acts[a.action] || a.action) + (a.target ? ` · ${a.target}` : '');
}

const visibleTo = user => a => isAdmin(user) || a.by === user.id || userById(a.by)?.role === 'rep';
const peopleFor = user => db.users.filter(u => !u.superAdmin || u.id === user.id).filter(u => isAdmin(user) || u.id === user.id || u.role === 'rep');

/** Quote statistics (when quotes were sent, which unit types, locations, floors and units were requested most). Shown on the overview page. */
export const QS = mkPeriod('all');
export function quoteStats({ user, redraw, lead, title }) {
  const D = dt(), A = D.au, T = t(), en = getLang() === 'en', [since, until] = bounds(QS);
  const qs = db.audit.filter(a => visibleTo(user)(a) && a.at >= since && a.at <= until && (!QS.emp || a.by === QS.emp) && a.action === 'quote.send' && a.detail?.units), units = qs.flatMap(q => q.detail.units);
  const tally = fn => { const m = new Map(); for (const u of units) for (const k of fn(u)) if (k) m.set(k, (m.get(k) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
  const byDay = (() => { const m = new Map(); for (const q of qs) m.set(dayKey(q.at), (m.get(dayKey(q.at)) || 0) + 1); return [...m].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 14).reverse(); })();
  const chips = periodFilter(QS, redraw, { emps: peopleFor(user) });
  const PO = { other: X().qt.other, empty: A.noQuotes }, dl = k => { const [y, m, d] = k.split('-').map(Number); return fmtDate(new Date(y, m - 1, d)); };
  return h('div.cpage.dsec', {}, h('h4.sech', {}, title || A.stats), chips, h('div.card2.dbox', {}, lead || null,
    h('div.sgrid', {}, h('div.card2', {}, h('h4', {}, A.byDay), pie(byDay.map(([k, n]) => [dl(k), n]), PO)), h('div.card2', {}, h('h4', {}, A.byAct), pie(tally(u => u.acts).map(([k, n]) => [T.actNames[k] || k, n]), PO)),
      h('div.card2', {}, h('h4', {}, A.byLoc), pie(tally(u => [en ? u.locEn : u.locAr]), PO)), h('div.card2', {}, h('h4', {}, A.byFloor), pie(tally(u => [u.floor]).map(([k, n]) => [T.floorNames[k] || k, n]), PO)),
      h('div.card2', {}, h('h4', {}, A.topUnits), pie(tally(u => [u.code]), PO)))));
}

/** Employee log: one movement table with period + employee filters. Quote statistics live on the overview page. */
const FS = mkPeriod('all');
export function auditPanes({ user, redraw }) {
  const D = dt(), A = D.au, en = getLang() === 'en', [since, until] = bounds(FS), vis = visibleTo(user);
  const list = () => db.audit.filter(a => vis(a) && a.at >= since && a.at <= until);
  const chips = periodFilter(FS, redraw);
  const cols = [
    { key: 'at', label: A.time, type: 'ro', get: a => full(a.at), sort: a => a.at, w: '15rem' },
    { key: 'byName', label: A.who, type: 'ro', fopts: () => peopleFor(user).map(u => ({ value: u.id, label: u.name })), fval: a => a.by, w: '12rem' },
    { key: 'what', label: A.action, type: 'ro', get: sentence, sort: sentence, w: '48rem' }
  ];
  const moves = dtable({ cols, rows: list, onEdit: () => {}, count: n => String(n) });
  return { chips, moves };
}
