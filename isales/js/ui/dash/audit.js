import { h } from '../dom.js';
import { db, isAdmin, userById } from '../../data/db.js';
import { dt } from './dt.js';
import { dtable } from './table.js';
import { conflictsBlock } from './approvals.js';
import { t, getLang } from '../../i18n.js';

const pad = n => String(n).padStart(2, '0');
const dayKey = at => { const d = new Date(at); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const full = at => { const d = new Date(at); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const RANGE_MS = { today: 0, d7: 7, d30: 30 };

/** One readable sentence per log entry ("who did what to which unit, from → to"). */
function sentence(a) {
  const D = dt(), en = getLang() === 'en', d = a.detail || {}, S = D.stOne, U = D.un, T = t();
  const fmtV = (k, v) => k === 'status' ? S[v] : k === 'dims' ? `${v[0]}×${v[1]}` : k === 'loc' ? (db.project.locations.find(l => l.id === v)?.[en ? 'en' : 'ar'] || '—') : k === 'acts' ? v.map(x => T.actNames[x] || x).join('، ') : String(v);
  const nameOf = k => ({ status: en ? 'status' : 'حالة', area: en ? 'area' : 'مساحة', dims: en ? 'dimensions' : 'أبعاد', loc: en ? 'location' : 'موقع', acts: en ? 'activities' : 'نشاطات' })[k] || k;
  if (a.action === 'unit.update' && d.to && d.from) return Object.keys(d.to).map(k => en ? `Changed ${nameOf(k)} of unit ${a.target}: ${fmtV(k, d.from[k])} → ${fmtV(k, d.to[k])}` : `غيّر ${nameOf(k)} الوحدة ${a.target} من ${fmtV(k, d.from[k])} إلى ${fmtV(k, d.to[k])}`).join(' · ');
  if (a.action === 'quote.send') { const n = d.units?.length || 0; return en ? `Sent a quote (${D.au.ch[d.channel === 'mail' ? 'mail' : 'wa']}) for ${n} unit(s): ${a.target}` : `بعت عرض سعر (${D.au.ch[d.channel === 'mail' ? 'mail' : 'wa']}) لعدد ${n} وحدة: ${a.target}`; }
  if (a.action === 'auth.login') return en ? 'Signed in' : 'سجّل دخول';
  if (a.action === 'ppm.set') return en ? `Price per m² ${a.target}: ${d.from ?? '—'} → ${d.to ?? '—'}` : `سعر المتر ${a.target}: ${d.from ?? '—'} ← ${d.to ?? '—'}`;
  if (a.action === 'unit.conflict') return en ? `Edit on unit ${a.target} conflicted and went to the manager` : `تعديل على الوحدة ${a.target} حصل فيه تعارض واتبعت للمدير`;
  return (D.au.acts[a.action] || a.action) + (a.target ? ` · ${a.target}` : '');
}
const bars = (rows, total, fmt = x => x) => rows.length ? h('div.sbars', {}, rows.slice(0, 6).map(([k, n]) => h('div.sbar', {}, h('span', {}, fmt(k)), h('div.sb', {}, h('i', { style: { width: Math.max(4, n / rows[0][1] * 100) + '%' } })), h('b.num', {}, String(n))))) : h('div.sub.dim', {}, dt().au.noQuotes);

/** Manager-readable log of employee actions, with quote statistics (when quotes were sent, which unit types and locations were requested most). */
let fRange = 'd30', fEmp = '';
export function auditPage({ user, redraw }) {
  const D = dt(), A = D.au, T = t(), en = getLang() === 'en';
  const visible = a => isAdmin(user) || a.by === user.id || userById(a.by)?.role === 'rep';
  const since = fRange === 'all' ? 0 : fRange === 'today' ? new Date().setHours(0, 0, 0, 0) : Date.now() - RANGE_MS[fRange] * 864e5;
  const list = () => db.audit.filter(a => visible(a) && a.at >= since && (!fEmp || a.by === fEmp));
  const qs = list().filter(a => a.action === 'quote.send' && a.detail?.units), units = qs.flatMap(q => q.detail.units);
  const tally = fn => { const m = new Map(); for (const u of units) for (const k of fn(u)) if (k) m.set(k, (m.get(k) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
  const byDay = (() => { const m = new Map(); for (const q of qs) m.set(dayKey(q.at), (m.get(dayKey(q.at)) || 0) + 1); return [...m].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 14).reverse(); })();
  const chips = h('div.chips', {}, ...['today', 'd7', 'd30', 'all'].map(k => h('button.pill.sm' + (fRange === k ? '.on' : ''), { onclick: () => { fRange = k; redraw(); } }, A.range[k])),
    h('select.dsel.sm', { onchange: e => { fEmp = e.target.value; redraw(); } }, h('option', { value: '' }, A.all), db.users.filter(u => isAdmin(user) || u.id === user.id || u.role === 'rep').map(u => h('option', { value: u.id, selected: u.id === fEmp }, u.name))));
  const kpis = h('div.kpis', {}, h('div.kpi', {}, h('div.kl', {}, A.quotes), h('div.kv.num', {}, String(qs.length))), h('div.kpi', {}, h('div.kl', {}, A.units), h('div.kv.num', {}, String(units.length))));
  const dayBars = byDay.length ? h('div.sbars', {}, byDay.map(([k, n]) => h('div.sbar', {}, h('span.num', {}, k.slice(8) + '/' + k.slice(5, 7)), h('div.sb', {}, h('i', { style: { width: Math.max(4, n / Math.max(...byDay.map(x => x[1])) * 100) + '%' } })), h('b.num', {}, String(n))))) : h('div.sub.dim', {}, A.noQuotes);
  const empRows = () => db.users.filter(u => isAdmin(user) || u.id === user.id || u.role === 'rep').map(u => { const mine = db.audit.filter(a => a.by === u.id && a.at >= since), q = mine.filter(a => a.action === 'quote.send');
    return { id: u.id, name: u.name, quotes: q.length, units: q.reduce((n, a) => n + (a.detail?.units?.length || 0), 0), last: mine[0]?.at || 0 }; });
  const empTable = dtable({ cols: [{ key: 'name', label: A.emp, type: 'ro', w: '14rem' }, { key: 'quotes', label: A.quotes, type: 'ro', w: '10rem' }, { key: 'units', label: A.units, type: 'ro', w: '10rem' }, { key: 'last', label: A.lastAct, type: 'ro', get: r => r.last ? full(r.last) : '—', sort: r => r.last, w: '14rem' }], rows: empRows, onEdit: () => {} });
  const cols = [
    { key: 'at', label: A.time, type: 'ro', get: a => full(a.at), sort: a => a.at, w: '15rem' },
    { key: 'byName', label: A.who, type: 'ro', w: '12rem' },
    { key: 'what', label: A.action, type: 'ro', get: sentence, sort: sentence, w: '48rem' }
  ];
  const logTable = dtable({ cols, rows: list, searchKeys: ['byName', sentence], searchPh: A.searchPh, onEdit: () => {}, count: n => String(n) });
  return h('div.cpage', {}, conflictsBlock(user), chips, h('h4.sech', {}, A.stats), kpis,
    h('div.sgrid', {}, h('div.card2', {}, h('h4', {}, A.byDay), dayBars), h('div.card2', {}, h('h4', {}, A.byAct), bars(tally(u => u.acts), 0, k => T.actNames[k] || k)),
      h('div.card2', {}, h('h4', {}, A.byLoc), bars(tally(u => [en ? u.locEn : u.locAr]))), h('div.card2', {}, h('h4', {}, A.byFloor), bars(tally(u => [u.floor]), 0, k => T.floorNames[k] || k)),
      h('div.card2', {}, h('h4', {}, A.topUnits), bars(tally(u => [u.code])))),
    h('h4.sech', {}, A.byEmp), empTable, h('h4.sech', {}, A.log), logTable);
}
