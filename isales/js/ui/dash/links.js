import { h } from '../dom.js';
import { db, isAdmin, userById } from '../../data/db.js';
import { getLang } from '../../i18n.js';
import { dtable } from './table.js';
import { listShares } from '../../sync.js';

const pad = n => String(n).padStart(2, '0');
const full = at => { if (!at) return '—'; const d = new Date(at); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const DAY = 864e5;
const L = {
  ar: { sent: 'لينكات اتبعتت', opened: 'اتفتحت', notOpened: 'ما اتفتحتش', late: 'ما اتفتحتش بعد يومين', rate: 'نسبة الفتح', units: 'وحدات اتبعتت', avg: 'متوسط الوقت لحد أول فتح',
    r: { d7: 'آخر 7 أيام', d30: 'آخر 30 يوم', all: 'كل اللينكات' }, all: 'كل الموظفين', emp: 'الموظف', byEmp: 'نسبة الفتح لكل موظف', links: 'اللينكات', time: 'وقت الإرسال', unitsCol: 'الوحدات', ch: 'اتبعت عن طريق',
    chs: { wa: 'واتساب', mail: 'إيميل', other: 'تطبيق تاني', copy: 'نسخ اللينك', '': 'غير محدد' }, state: 'الحالة', open: 'اتفتح', no: 'لسه', opens: 'عدد الفتحات', first: 'أول فتح', last: 'آخر فتح', search: 'ابحث باسم الموظف أو كود الوحدة…',
    topSent: 'أكتر وحدات اتبعتت', topOpened: 'أكتر وحدات اتفتحت عند العملاء', byCh: 'القناة ونسبة الفتح', empty: 'مفيش بيانات لسه', load: 'جاري التحميل…', fail: 'تعذر تحميل الإحصائيات (محتاج اتصال بالسيرفر)', min: 'دقيقة', hr: 'ساعة', day: 'يوم', expiry: 'اللينكات بتتمسح تلقائي بعد 60 يوم.' },
  en: { sent: 'Links sent', opened: 'Opened', notOpened: 'Not opened', late: 'Not opened after 2 days', rate: 'Open rate', units: 'Units sent', avg: 'Avg. time to first open',
    r: { d7: 'Last 7 days', d30: 'Last 30 days', all: 'All links' }, all: 'All employees', emp: 'Employee', byEmp: 'Open rate by employee', links: 'Links', time: 'Sent', unitsCol: 'Units', ch: 'Sent via',
    chs: { wa: 'WhatsApp', mail: 'Email', other: 'Other app', copy: 'Copied link', '': 'Unknown' }, state: 'Status', open: 'Opened', no: 'Not yet', opens: 'Opens', first: 'First open', last: 'Last open', search: 'Search employee or unit code…',
    topSent: 'Most sent units', topOpened: 'Most opened units', byCh: 'Channel and open rate', empty: 'No data yet', load: 'Loading…', fail: 'Could not load statistics (needs the server)', min: 'min', hr: 'h', day: 'd', expiry: 'Links are deleted automatically after 60 days.' } };
let fRange = 'd30', fEmp = '', cache = null;
const dur = (ms, S) => ms < 36e5 ? `${Math.max(1, Math.round(ms / 6e4))} ${S.min}` : ms < DAY ? `${Math.round(ms / 36e5)} ${S.hr}` : `${Math.round(ms / DAY * 10) / 10} ${S.day}`;
const bars = (rows, S, fmt = x => x) => rows.length ? h('div.sbars', {}, rows.slice(0, 6).map(([k, n, tx]) => h('div.sbar', {}, h('span', {}, fmt(k, n)), h('div.sb', {}, h('i', { style: { width: Math.max(4, n / rows[0][1] * 100) + '%' } })), h('b.num', {}, tx || String(n))))) : h('div.sub.dim', {}, S.empty);
const top = (m, n = 6) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n);

/** Client-link statistics: an employee sees his own links, managers and the admin see everyone's (who sent, was it opened, how many times, when). */
export function linksPage({ user, redraw }) {
  const S = L[getLang() === 'en' ? 'en' : 'ar'], root = h('div.cpage', {}, h('div.sub.dim', {}, S.load));
  const all = isAdmin(user) || user.role === 'manager';
  const draw = shares => {
    const since = fRange === 'all' ? 0 : Date.now() - (fRange === 'd7' ? 7 : 30) * DAY;
    const list = shares.filter(s => s.created >= since && (!fEmp || s.uid === fEmp)), nm = id => userById(id)?.name || '—';
    const opened = list.filter(s => s.opens > 0), late = list.filter(s => !s.opens && Date.now() - s.created > 2 * DAY);
    const unitsSent = list.reduce((n, s) => n + s.n, 0), pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
    const firstGaps = opened.map(s => s.first_open - s.created).filter(x => x >= 0);
    const kpi = (l, v) => h('div.kpi', {}, h('div.kl', {}, l), h('div.kv.num', {}, String(v)));
    const sentU = new Map(), openU = new Map(); for (const s of list) for (const c of s.codes) { sentU.set(c, (sentU.get(c) || 0) + 1); if (s.opens) openU.set(c, (openU.get(c) || 0) + 1); }
    const chM = new Map(); for (const s of list) { const k = s.ch || ''; const o = chM.get(k) || [0, 0]; o[0]++; if (s.opens) o[1]++; chM.set(k, o); }
    const chips = h('div.chips', {}, ...['d7', 'd30', 'all'].map(k => h('button.pill.sm' + (fRange === k ? '.on' : ''), { onclick: () => { fRange = k; draw(cache); } }, S.r[k])),
      all ? h('select.dsel.sm', { onchange: e => { fEmp = e.target.value; draw(cache); } }, h('option', { value: '' }, S.all), [...new Set(shares.map(s => s.uid))].map(id => h('option', { value: id, selected: id === fEmp }, nm(id)))) : null);
    const emps = [...new Set(list.map(s => s.uid))].map(id => { const m = list.filter(s => s.uid === id), o = m.filter(s => s.opens); return { id, name: nm(id), sent: m.length, units: m.reduce((n, s) => n + s.n, 0), opened: o.length, rate: m.length ? o.length / m.length : 0, opens: m.reduce((n, s) => n + s.opens, 0), last: Math.max(0, ...m.map(s => s.last_open || 0)) }; }).sort((a, b) => b.sent - a.sent);
    const empTable = all ? dtable({ cols: [{ key: 'name', label: S.emp, type: 'ro', w: '14rem' }, { key: 'sent', label: S.sent, type: 'ro', w: '9rem' }, { key: 'units', label: S.units, type: 'ro', w: '9rem' }, { key: 'opened', label: S.opened, type: 'ro', w: '9rem' },
      { key: 'rate', label: S.rate, type: 'ro', get: r => pct(r.opened, r.sent), sort: r => r.rate, w: '9rem' }, { key: 'opens', label: S.opens, type: 'ro', w: '9rem' }, { key: 'last', label: S.last, type: 'ro', get: r => full(r.last), sort: r => r.last, w: '15rem' }], rows: () => emps, searchKeys: ['name'], onEdit: () => {}, count: n => String(n) }) : null;
    const cols = [{ key: 'created', label: S.time, type: 'ro', get: s => full(s.created), sort: s => s.created, w: '15rem' },
      ...(all ? [{ key: 'who', label: S.emp, type: 'ro', get: s => nm(s.uid), sort: s => nm(s.uid), w: '12rem' }] : []),
      { key: 'codes', label: S.unitsCol, type: 'ro', get: s => s.codes.join(' · '), w: '22rem' }, { key: 'ch', label: S.ch, type: 'ro', get: s => S.chs[s.ch || ''], w: '11rem' },
      { key: 'st', label: S.state, type: 'ro', get: s => s.opens ? '✓ ' + S.open : S.no, sort: s => s.opens, w: '9rem' }, { key: 'opens', label: S.opens, type: 'ro', w: '9rem' },
      { key: 'first_open', label: S.first, type: 'ro', get: s => full(s.first_open), sort: s => s.first_open || 0, w: '15rem' }, { key: 'last_open', label: S.last, type: 'ro', get: s => full(s.last_open), sort: s => s.last_open || 0, w: '15rem' }];
    const table = dtable({ cols, rows: () => list, searchKeys: ['who', 'codes'], searchPh: S.search, onEdit: () => {}, count: n => String(n) });
    root.replaceChildren(chips,
      h('div.kpis', {}, kpi(S.sent, list.length), kpi(S.opened, opened.length), kpi(S.rate, pct(opened.length, list.length)), kpi(S.notOpened, list.length - opened.length), kpi(S.late, late.length), kpi(S.units, unitsSent), kpi(S.avg, firstGaps.length ? dur(firstGaps.reduce((a, b) => a + b, 0) / firstGaps.length, S) : '—')),
      h('div.sgrid', {}, h('div.card2', {}, h('h4', {}, S.topSent), bars(top(sentU), S)), h('div.card2', {}, h('h4', {}, S.topOpened), bars(top(openU), S)),
        h('div.card2', {}, h('h4', {}, S.byCh), bars(top(new Map([...chM].map(([k, [n]]) => [k, n])), 5).map(([k, n]) => [k, n, pct(chM.get(k)[1], n)]), S, (k, n) => `${S.chs[k]} (${n})`))),
      all ? h('h4.sech', {}, S.byEmp) : null, empTable, h('h4.sech', {}, S.links), table, h('div.sub.dim', {}, S.expiry));
  };
  (async () => { if (cache) draw(cache); const r = await listShares(); if (r.shares) { cache = r.shares; draw(cache); } else if (!cache) root.replaceChildren(h('div.sub.dim', {}, S.fail)); })();
  return root;
}
