import { h } from '../dom.js';
import { db, isAdmin, userById, listPriceOf, locName } from '../../data/db.js';
import { getLang, t } from '../../i18n.js';
import { fmtDate, toInputDate } from '../../core/date.js';
import { listShares } from '../../sync.js';
import { store, refresh, isOverdue, STATUSES } from '../../clients.js';
import { xlsxBook, download } from '../xlsx.js';
import { toast } from '../dialog.js';
import { dt } from './dt.js';
import { X } from './strings.js';

// "التقارير": one page where the user ticks what the report should contain, picks a period, and downloads it as PDF or Excel.
// Every number comes from data already on the device (unit table, activity log, quotes cache, clients cache), so it also works offline.
const DAY = 864e5;
const TX = {
  ar: {
    title: 'التقارير', intro: 'حدّد العناصر التي تريد تضمينها في التقرير، ثم اختر الفترة الزمنية، ثم اعرض التقرير أو نزّله.',
    scopeOwn: 'يتضمن التقرير أعمالك أنت فقط.', scopeAll: 'يتضمن التقرير أعمال الفريق كله.',
    period: 'الفترة الزمنية', r: { w: 'آخر أسبوع', m: 'آخر شهر', custom: 'فترة مخصصة', all: 'الكل' }, from: 'من', to: 'إلى', emp: 'الموظف', allEmp: 'كل الموظفين',
    selAll: 'تحديد الكل', selNone: 'إلغاء التحديد', show: 'عرض التقرير', pdf: 'تنزيل PDF', xls: 'تصدير Excel', none: 'اختر عنصرًا واحدًا على الأقل لتضمينه في التقرير.', busy: 'جارٍ إعداد الملف…', fail: 'تعذر إعداد الملف', empty: 'لا توجد بيانات في هذه الفترة', snapshot: 'الحالة الحالية', cont: 'تابع',
    rTitle: 'تقرير iSALES', created: 'تاريخ الإعداد', by: 'أعدّه', summarySheet: 'ملخص التقرير', unitsFor: 'الوحدات المشمولة', sections: 'الأقسام المضمّنة',
    sec: { sales: 'المبيعات والحجوزات', quotes: 'عروض الأسعار', clients: 'العملاء', units: 'الوحدات', team: 'نشاط الفريق' },
    it: {
      salesSum: 'ملخص المبيعات والحجوزات', salesEmp: 'المبيعات حسب الموظف', salesWeek: 'المبيعات الأسبوعية', salesList: 'تفاصيل عمليات الحجز والبيع',
      qSum: 'ملخص عروض الأسعار', qTop: 'الوحدات الأكثر إرسالًا', qCh: 'عروض الأسعار حسب قناة الإرسال', qEmp: 'عروض الأسعار حسب الموظف',
      cSum: 'ملخص العملاء والتحويل', cSrc: 'مصادر العملاء', cLate: 'متابعات متأخرة', cEmp: 'العملاء حسب الموظف',
      uFloor: 'حالة الوحدات حسب الدور', uLoc: 'حالة الوحدات حسب موقع الوحدة', uAct: 'حالة الوحدات حسب النشاط', uPpm: 'متوسط سعر المتر', uStock: 'قيمة المخزون',
      tPerf: 'أداء كل موظف', tAct: 'عدد الإجراءات لكل موظف', tLog: 'آخر الإجراءات في سجل النشاط'
    },
    h: {
      item: 'البند', count: 'العدد', value: 'القيمة', emp: 'الموظف', res: 'حجوزات', resV: 'قيمة الحجوزات', sold: 'مبيعات', soldV: 'قيمة المبيعات', week: 'الأسبوع (يبدأ من)', date: 'التاريخ', unit: 'الوحدة', floor: 'الدور', loc: 'موقع الوحدة', act: 'النشاط', op: 'العملية', price: 'السعر',
      sentU: 'مرات الإرسال', openedU: 'مرات الفتح', ch: 'القناة', sent: 'أُرسلت', opened: 'فُتحت', rate: 'نسبة الفتح', status: 'الحالة', src: 'المصدر', conv: 'تم البيع', convR: 'نسبة التحويل', client: 'العميل', phone: 'الهاتف', follow: 'موعد المتابعة', senders: 'الموظفون',
      avail: 'متاحة', reserved: 'محجوزة', soldU: 'مباعة', total: 'الإجمالي', availV: 'قيمة المتاح', ppm: 'متوسط سعر المتر', avgP: 'متوسط سعر الوحدة', units: 'عدد الوحدات', area: 'المساحة الكلية (م²)',
      logins: 'تسجيلات الدخول', unitEd: 'تعديلات الوحدات', quotes: 'عروض الأسعار', clientsA: 'إجراءات العملاء', other: 'أخرى', calls: 'المكالمات', newCl: 'عملاء أُضيفوا', actn: 'الإجراء', target: 'الهدف', all: 'الإجمالي'
    },
    row: { sold: 'عمليات البيع', reserved: 'عمليات الحجز', sentQ: 'عروض أسعار أُرسلت', unitsQ: 'وحدات أُرسلت', clientsQ: 'عملاء أُرسل لهم', openedQ: 'عروض أسعار فُتحت', notOpenedQ: 'عروض أسعار لم تُفتح', rateQ: 'نسبة الفتح', avgOpen: 'متوسط الوقت حتى أول فتح', newC: 'عملاء جدد', convRate: 'نسبة التحويل إلى بيع', lateNow: 'متابعات متأخرة حاليًا', unspecified: 'غير محدد', none: 'بدون', stockAvail: 'قيمة الوحدات المتاحة', stockRes: 'قيمة الوحدات المحجوزة', stockSold: 'قيمة الوحدات المباعة', stockAll: 'القيمة الإجمالية' },
    note: { value: 'القيمة محسوبة بالسعر الحالي للوحدة بالخطة الافتراضية.', ppm: 'متوسط سعر المتر = إجمالي أسعار الوحدات ÷ إجمالي مساحاتها.', act: 'الوحدة التي لها أكثر من نشاط تُحسب ضمن كل نشاط منها.' },
    min: 'دقيقة', hr: 'ساعة', day: 'يوم', egp: 'جنيه مصري', op: { sold: 'بيع', reserved: 'حجز', available: 'إتاحة' }
  },
  en: {
    title: 'Reports', intro: 'Tick what the report should contain, choose the period, then view it or download it.',
    scopeOwn: 'The report covers your own work only.', scopeAll: 'The report covers the whole team.',
    period: 'Period', r: { w: 'Last week', m: 'Last month', custom: 'Custom', all: 'All' }, from: 'From', to: 'To', emp: 'Employee', allEmp: 'All employees',
    selAll: 'Select all', selNone: 'Clear', show: 'View report', pdf: 'Download PDF', xls: 'Export Excel', none: 'Tick at least one item to include in the report.', busy: 'Preparing the file…', fail: 'Could not prepare the file', empty: 'No data in this period', snapshot: 'Current state', cont: 'cont.',
    rTitle: 'iSALES report', created: 'Created', by: 'Prepared by', summarySheet: 'Report summary', unitsFor: 'Units included', sections: 'Included sections',
    sec: { sales: 'Sales and reservations', quotes: 'Price quotes', clients: 'Clients', units: 'Units', team: 'Team activity' },
    it: {
      salesSum: 'Sales and reservations summary', salesEmp: 'Sales by employee', salesWeek: 'Weekly sales', salesList: 'Reservation and sale details',
      qSum: 'Quotes summary', qTop: 'Most-sent units', qCh: 'Quotes by channel', qEmp: 'Quotes by employee',
      cSum: 'Clients and conversion summary', cSrc: 'Client sources', cLate: 'Overdue follow-ups', cEmp: 'Clients by employee',
      uFloor: 'Unit status by floor', uLoc: 'Unit status by location', uAct: 'Unit status by activity', uPpm: 'Average price per m²', uStock: 'Inventory value',
      tPerf: 'Performance per employee', tAct: 'Actions per employee', tLog: 'Latest activity-log entries'
    },
    h: {
      item: 'Item', count: 'Count', value: 'Value', emp: 'Employee', res: 'Reservations', resV: 'Reserved value', sold: 'Sales', soldV: 'Sales value', week: 'Week (starting)', date: 'Date', unit: 'Unit', floor: 'Floor', loc: 'Location', act: 'Activity', op: 'Action', price: 'Price',
      sentU: 'Times sent', openedU: 'Times opened', ch: 'Channel', sent: 'Sent', opened: 'Opened', rate: 'Open rate', status: 'Status', src: 'Source', conv: 'Sold', convR: 'Conversion', client: 'Client', phone: 'Phone', follow: 'Follow-up date', senders: 'Employees',
      avail: 'Available', reserved: 'Reserved', soldU: 'Sold', total: 'Total', availV: 'Available value', ppm: 'Avg price per m²', avgP: 'Avg unit price', units: 'Units', area: 'Total area (m²)',
      logins: 'Sign-ins', unitEd: 'Unit edits', quotes: 'Quotes', clientsA: 'Client actions', other: 'Other', calls: 'Calls', newCl: 'Clients added', actn: 'Action', target: 'Target', all: 'Total'
    },
    row: { sold: 'Sales', reserved: 'Reservations', sentQ: 'Quotes sent', unitsQ: 'Units sent', clientsQ: 'Clients reached', openedQ: 'Quotes opened', notOpenedQ: 'Quotes not opened', rateQ: 'Open rate', avgOpen: 'Average time to first open', newC: 'New clients', convRate: 'Conversion to sale', lateNow: 'Overdue follow-ups now', unspecified: 'Unspecified', none: 'None', stockAvail: 'Value of available units', stockRes: 'Value of reserved units', stockSold: 'Value of sold units', stockAll: 'Total value' },
    note: { value: 'Value uses each unit’s current price on the default plan.', ppm: 'Average price per m² = total unit prices ÷ total areas.', act: 'A unit with several activities is counted under each of them.' },
    min: 'min', hr: 'h', day: 'days', egp: 'EGP', op: { sold: 'Sale', reserved: 'Reservation', available: 'Made available' }
  }
};
const R = () => TX[getLang() === 'en' ? 'en' : 'ar'];
const nf = n => Math.round(+n || 0).toLocaleString('en-US');
const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
const num = v => typeof v === 'number' ? (Number.isInteger(v) ? nf(v) : v.toLocaleString('en-US', { maximumFractionDigits: 1 })) : v == null || v === '' ? '—' : String(v);
const dur = ms => { const T = R(); return ms == null ? '—' : ms < 36e5 ? `${Math.max(1, Math.round(ms / 6e4))} ${T.min}` : ms < DAY ? `${Math.round(ms / 36e5)} ${T.hr}` : `${Math.round(ms / DAY * 10) / 10} ${T.day}`; };
const weekStart = at => { const d = new Date(at); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 1) % 7); return d.getTime(); }; // weeks start on Saturday
const lg = () => getLang() === 'en' ? 'en' : 'ar';
const floorName = c => t().floorNames?.[c] || c;
const actName = a => t().actNames?.[a] || a;
const nm = (id, fallback) => userById(id)?.name || fallback || '—';
const readShares = () => { try { return JSON.parse(localStorage.getItem('isales.shares.v1')) || []; } catch { return []; } };

/** The checkable items. build(c) returns one block or a list of blocks: { title?, head, rows, note? }. */
const SECTIONS = () => { const T = R(); return [
  { id: 'sales', items: [
    { id: 'salesSum', build: c => ({ head: [T.h.item, T.h.count, T.h.value + ` (${T.egp})`], rows: ['sold', 'reserved'].map(k => [T.row[k], c.ev[k].length, c.ev[k].reduce((n, e) => n + e.price, 0)]), note: T.note.value }) },
    { id: 'salesEmp', all: true, build: c => { const ids = [...new Set(c.ev.sold.concat(c.ev.reserved).map(e => e.by))];
      return { head: [T.h.emp, T.h.res, T.h.resV, T.h.sold, T.h.soldV], rows: ids.map(id => { const r = c.ev.reserved.filter(e => e.by === id), s = c.ev.sold.filter(e => e.by === id); return [nm(id, (r[0] || s[0]).byName), r.length, r.reduce((n, e) => n + e.price, 0), s.length, s.reduce((n, e) => n + e.price, 0)]; }).sort((a, b) => b[3] - a[3] || b[1] - a[1]), note: T.note.value }; } },
    { id: 'salesWeek', build: c => { const m = new Map(); for (const e of [...c.ev.sold, ...c.ev.reserved]) { const k = weekStart(e.at), o = m.get(k) || [0, 0, 0]; if (e.op === 'sold') { o[1]++; o[2] += e.price; } else o[0]++; m.set(k, o); }
      return { head: [T.h.week, T.h.res, T.h.sold, T.h.soldV + ` (${T.egp})`], rows: [...m].sort((a, b) => a[0] - b[0]).map(([k, o]) => [fmtDate(k), o[0], o[1], o[2]]), note: T.note.value }; } },
    { id: 'salesList', build: c => ({ head: [T.h.date, T.h.unit, T.h.floor, T.h.loc, T.h.op, T.h.emp, T.h.price + ` (${T.egp})`], rows: c.ev.all.map(e => [fmtDate(e.at, true), e.code, floorName(e.floor), e.loc, T.op[e.op], nm(e.by, e.byName), e.price]) }) }
  ] },
  { id: 'quotes', items: [
    { id: 'qSum', build: c => { const q = c.shares, o = q.filter(s => s.opens > 0), gaps = o.map(s => s.first_open - s.created).filter(x => x >= 0), ck = s => s.client_id || s.cphone || s.cname || '';
      return { head: [T.h.item, T.h.count], rows: [[T.row.sentQ, q.length], [T.row.unitsQ, q.reduce((n, s) => n + (s.n || 0), 0)], [T.row.clientsQ, new Set(q.map(ck).filter(Boolean)).size], [T.row.openedQ, o.length], [T.row.notOpenedQ, q.length - o.length], [T.row.rateQ, pct(o.length, q.length)], [T.row.avgOpen, gaps.length ? dur(gaps.reduce((a, b) => a + b, 0) / gaps.length) : '—']] }; } },
    { id: 'qTop', build: c => { const m = new Map(); for (const s of c.shares) for (const k of s.codes || []) { const o = m.get(k) || [0, 0]; o[0]++; if (s.opens) o[1]++; m.set(k, o); }
      return { head: [T.h.unit, T.h.sentU, T.h.openedU], rows: [...m].sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1]).slice(0, 15).map(([k, o]) => [k, o[0], o[1]]) }; } },
    { id: 'qCh', build: c => { const S = X().qt, m = new Map(); for (const s of c.shares) { const k = s.ch || '', o = m.get(k) || [0, 0]; o[0]++; if (s.opens) o[1]++; m.set(k, o); }
      return { head: [T.h.ch, T.h.sent, T.h.opened, T.h.rate], rows: [...m].sort((a, b) => b[1][0] - a[1][0]).map(([k, o]) => [S.chs[k] || k, o[0], o[1], pct(o[1], o[0])]) }; } },
    { id: 'qEmp', all: true, build: c => { const ids = [...new Set(c.shares.map(s => s.uid))];
      return { head: [T.h.emp, T.h.sent, T.h.opened, T.h.rate, T.h.units], rows: ids.map(id => { const m = c.shares.filter(s => s.uid === id), o = m.filter(s => s.opens > 0); return [nm(id), m.length, o.length, pct(o.length, m.length), m.reduce((n, s) => n + (s.n || 0), 0)]; }).sort((a, b) => b[1] - a[1]) }; } }
  ] },
  { id: 'clients', items: [
    { id: 'cSum', build: c => { const C = X().cl, l = c.clients, sold = l.filter(x => x.status === 'sold').length;
      return { head: [T.h.item, T.h.count], rows: [[T.row.newC, l.length], ...STATUSES.map(k => [C.st[k], l.filter(x => x.status === k).length]), [T.row.convRate, pct(sold, l.length)], [T.row.lateNow, c.late.length]] }; } },
    { id: 'cSrc', build: c => { const m = new Map(); for (const x of c.clients) { const o = m.get(x.source || '') || [0, 0]; o[0]++; if (x.status === 'sold') o[1]++; m.set(x.source || '', o); }
      const sn = id => { const s = (db.project.clientSources || []).find(y => y.id === id); return s ? (s[lg()] || s.ar) : T.row.unspecified; };
      return { head: [T.h.src, T.h.count, T.h.conv, T.h.convR], rows: [...m].sort((a, b) => b[1][0] - a[1][0]).map(([k, o]) => [sn(k), o[0], o[1], pct(o[1], o[0])]) }; } },
    { id: 'cLate', note: 'snapshot', build: c => { const C = X().cl; return { head: [T.h.client, T.h.phone, T.h.follow, T.h.status, T.h.senders], rows: c.late.map(x => [x.name || '—', x.phone || (x.phones || [])[0] || '', fmtDate(x.follow), C.st[x.status] || x.status, (x.senders || []).map(id => nm(id)).join('، ')]) }; } },
    { id: 'cEmp', all: true, build: c => { const ids = [...new Set(c.clients.flatMap(x => x.senders || []))];
      return { head: [T.h.emp, T.h.count, T.h.conv, T.h.convR], rows: ids.map(id => { const m = c.clients.filter(x => (x.senders || []).includes(id)), s = m.filter(x => x.status === 'sold').length; return [nm(id), m.length, s, pct(s, m.length)]; }).sort((a, b) => b[1] - a[1]) }; } }
  ] },
  { id: 'units', items: [
    { id: 'uFloor', snap: true, build: c => groupStatus(c, u => u.floor, k => floorName(k), T.h.floor, db.project.floors.map(f => f.code)) },
    { id: 'uLoc', snap: true, build: c => groupStatus(c, u => u.loc || '', k => k ? (db.project.locations.find(l => l.id === k)?.[lg()] || k) : T.row.none, T.h.loc, db.project.locations.map(l => l.id)) },
    { id: 'uAct', snap: true, build: c => { const base = groupStatus(c, null, k => actName(k), T.h.act, Object.keys(t().actNames || {}), u => u.acts || []); base.note = T.note.act; return base; } },
    { id: 'uPpm', snap: true, build: c => { const mk = (title, key, label, order) => { const m = new Map(); for (const u of c.units) { const p = listPriceOf(u); if (!(p > 0)) continue; const k = key(u), o = m.get(k) || [0, 0, 0]; o[0]++; o[1] += p; o[2] += u.area || 0; m.set(k, o); }
        return { title, head: [label, T.h.units, T.h.area, T.h.ppm + ` (${T.egp})`, T.h.avgP + ` (${T.egp})`], rows: order.filter(k => m.has(k)).map(k => { const o = m.get(k); return [label === T.h.floor ? floorName(k) : (db.project.locations.find(l => l.id === k)?.[lg()] || T.row.none), o[0], o[2], o[2] ? Math.round(o[1] / o[2]) : 0, Math.round(o[1] / o[0])]; }), note: T.note.ppm }; };
      return [mk(T.h.floor, u => u.floor, T.h.floor, db.project.floors.map(f => f.code)), mk(T.h.loc, u => u.loc || '', T.h.loc, ['', ...db.project.locations.map(l => l.id)])]; } },
    { id: 'uStock', snap: true, build: c => { const v = s => c.units.filter(u => u.status === s).reduce((n, u) => n + listPriceOf(u), 0);
      return { head: [T.h.item, T.h.value + ` (${T.egp})`], rows: [[T.row.stockAvail, v('available')], [T.row.stockRes, v('reserved')], [T.row.stockSold, v('sold')], [T.row.stockAll, v('available') + v('reserved') + v('sold')]], note: T.note.value }; } }
  ] },
  { id: 'team', items: [
    { id: 'tPerf', build: c => { const ids = [...new Set([...c.ev.all.map(e => e.by), ...c.shares.map(s => s.uid), ...c.aud.filter(a => /^client\.(call|add)$/.test(a.action)).map(a => a.by)].filter(Boolean))];
      return { head: [T.h.emp, T.h.sold, T.h.res, T.h.quotes, T.h.rate, T.h.calls, T.h.newCl], rows: ids.map(id => { const sh = c.shares.filter(s => s.uid === id), op = sh.filter(s => s.opens > 0).length, a = c.aud.filter(x => x.by === id);
        return [nm(id), c.ev.sold.filter(e => e.by === id).length, c.ev.reserved.filter(e => e.by === id).length, sh.length, pct(op, sh.length), a.filter(x => x.action === 'client.call').length, a.filter(x => x.action === 'client.add').length]; }).sort((a, b) => b[1] - a[1] || b[3] - a[3]) }; } },
    { id: 'tAct', build: c => { const ids = [...new Set(c.aud.map(a => a.by).filter(Boolean))], kind = a => a.action === 'auth.login' ? 0 : a.action.startsWith('unit.') ? 1 : a.action === 'quote.send' ? 2 : a.action.startsWith('client.') ? 3 : 4;
      return { head: [T.h.emp, T.h.logins, T.h.unitEd, T.h.quotes, T.h.clientsA, T.h.other, T.h.all], rows: ids.map(id => { const m = c.aud.filter(a => a.by === id), k = [0, 0, 0, 0, 0]; m.forEach(a => k[kind(a)]++); return [nm(id), ...k, m.length]; }).sort((a, b) => b[6] - a[6]) }; } },
    { id: 'tLog', build: c => { const D = dt(); return { head: [T.h.date, T.h.emp, T.h.actn, T.h.target], rows: c.aud.slice(0, 100).map(a => [fmtDate(a.at, true), nm(a.by, a.byName), D.au.acts[a.action] || a.action, a.target || '']) }; } }
  ] }
]; };
/** Unit-status table per group (floor / location / activity). */
function groupStatus(c, key, label, head, order, multi) {
  const T = R(), m = new Map(order.map(k => [k, { available: [0, 0], reserved: [0, 0], sold: [0, 0] }]));
  for (const u of c.units) for (const k of multi ? multi(u) : [key(u)]) { if (!m.has(k)) m.set(k, { available: [0, 0], reserved: [0, 0], sold: [0, 0] }); const o = m.get(k)[u.status]; if (o) { o[0]++; o[1] += listPriceOf(u); } }
  return { head: [head, T.h.avail, T.h.reserved, T.h.soldU, T.h.total, T.h.availV + ` (${T.egp})`], rows: [...m].filter(([, o]) => o.available[0] + o.reserved[0] + o.sold[0]).map(([k, o]) => [label(k), o.available[0], o.reserved[0], o.sold[0], o.available[0] + o.reserved[0] + o.sold[0], o.available[1]]) };
}

/* ---- state kept while the dashboard stays open ---- */
let sel = new Set(['salesSum', 'qSum', 'cSum', 'uFloor', 'tPerf']), range = 'm', fFrom = '', fTo = '', fEmp = '';

/** Collects the data the checked items need (period + employee filter + role scope). */
async function collect(user) {
  const all = isAdmin(user) || user.role === 'manager', now = Date.now();
  const lo = range === 'w' ? now - 7 * DAY : range === 'm' ? now - 30 * DAY : range === 'custom' && fFrom ? new Date(fFrom + 'T00:00').getTime() : 0, hi = range === 'custom' && fTo ? new Date(fTo + 'T23:59:59').getTime() : Infinity;
  const who = all ? fEmp : user.id, inR = at => at >= lo && at <= hi, mine = id => !who || id === who;
  let shares = readShares(); const r = await listShares(); if (r.shares) { shares = r.shares; try { localStorage.setItem('isales.shares.v1', JSON.stringify(shares)); } catch { /* full */ } }
  shares = shares.filter(s => inR(s.created) && mine(s.uid));
  const cs = (await refresh().catch(() => store)).list || store.list, lateAll = cs.filter(isOverdue).filter(x => !who || (x.senders || []).includes(who));
  const clients = cs.filter(x => inR(x.created || 0) && (!who || (x.senders || []).includes(who)));
  const aud = db.audit.filter(a => inR(a.at) && mine(a.by));
  const ev = { sold: [], reserved: [], all: [] };
  for (const a of aud) { const st = a.action === 'unit.update' && a.detail?.to?.status; if (!st || !['sold', 'reserved', 'available'].includes(st)) continue; const u = db.units[a.target]; if (!u) continue;
    const e = { at: a.at, by: a.by, byName: a.byName, code: a.target, floor: u.floor, loc: locName(u, lg()), op: st, price: listPriceOf(u) }; if (st !== 'available') ev[st].push(e); ev.all.push(e); }
  ev.all = ev.all.filter(e => e.op !== 'available');
  return { shares, clients, late: lateAll, aud, ev, units: Object.values(db.units).sort((a, b) => String(a.code).localeCompare(String(b.code), 'en', { numeric: true })), all, who };
}
const periodText = () => { const T = R(); return range === 'custom' ? `${T.from} ${fFrom ? fmtDate(new Date(fFrom + 'T12:00')) : '—'} ${T.to} ${fTo ? fmtDate(new Date(fTo + 'T12:00')) : '—'}` : T.r[range]; };
async function buildReport(user) {
  const T = R(), c = await collect(user), out = [];
  for (const s of SECTIONS()) { const items = s.items.filter(i => sel.has(i.id) && (!i.all || c.all)); if (!items.length) continue;
    const blocks = []; for (const i of items) { const b = i.build(c); for (const x of [].concat(b)) blocks.push({ ...x, title: x.title ? `${T.it[i.id]} · ${x.title}` : T.it[i.id], snap: i.snap || i.id === 'cLate' }); }
    out.push({ id: s.id, title: T.sec[s.id], blocks }); }
  return { sections: out, meta: { period: periodText(), who: c.who ? nm(c.who) : (c.all ? T.allEmp : nm(user.id)), user: user.name, at: Date.now() } };
}

/* ---- Excel: one sheet for the summary, then one sheet per block ---- */
function toExcel(rep) {
  const T = R(), sheets = [{ name: T.summarySheet, rows: [[T.rTitle, ''], [T.period, rep.meta.period], [T.emp, rep.meta.who], [T.by, rep.meta.user], [T.created, fmtDate(rep.meta.at, true)], [''], [T.sections, ''], ...rep.sections.flatMap(s => s.blocks.map(b => [s.title, b.title]))] }];
  for (const s of rep.sections) for (const b of s.blocks) sheets.push({ name: b.title, rows: [b.head, ...(b.rows.length ? b.rows : [[T.empty]])] });
  return xlsxBook(sheets, lg() === 'ar');
}

/* ---- PDF: A4 pages rendered from HTML (so Arabic letters join correctly), tables continue on the next page ---- */
const loadScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL(src, import.meta.url).href; s.onload = ok; s.onerror = no; document.head.append(s); });
const tbl = (b, rows) => h('table.rp-t', {}, h('thead', {}, h('tr', {}, b.head.map(x => h('th', {}, x)))), h('tbody', {}, rows.map(r => h('tr', {}, r.map(v => h('td', {}, num(v)))))));
async function toPdf(rep) {
  if (!window.jspdf) await loadScript('../../../vendor/jspdf.umd.min.js');
  if (!window.html2canvas) await loadScript('../../../vendor/html2canvas.min.js');
  const T = R(), W = 794, H = 1123, LIM = H - 70, root = h('div.pdfroot', { dir: lg() === 'ar' ? 'rtl' : 'ltr' }); document.body.append(root);
  await document.fonts?.ready;
  const pages = [], add = first => { const pg = h('div.pdfpage.rp-page', {}, first ? h('div.pdf-h', {}, h('span', {}, 'iSALES'), h('b', {}, T.rTitle)) : h('div.pdf-h.small', {}, h('span', {}, 'iSALES'), h('b', {}, T.rTitle)), h('div.rp-body'), h('div.pdf-f', {}, 'iSALES')); root.append(pg); pages.push(pg); return pg; };
  const bottom = (pg, el) => el.getBoundingClientRect().bottom - pg.getBoundingClientRect().top;
  let pg = add(true), body = pg.querySelector('.rp-body');
  const meta = h('div.rp-meta', {}, h('div', {}, h('span', {}, T.period + ': '), h('b', {}, rep.meta.period)), h('div', {}, h('span', {}, T.emp + ': '), h('b', {}, rep.meta.who)), h('div', {}, h('span', {}, T.by + ': '), h('b', {}, rep.meta.user)), h('div', {}, h('span', {}, T.created + ': '), h('b', {}, fmtDate(rep.meta.at, true))));
  body.append(meta);
  const fresh = () => { pg = add(false); body = pg.querySelector('.rp-body'); };
  const place = el => { body.append(el); if (bottom(pg, el) > LIM && body.children.length > 1) { el.remove(); fresh(); body.append(el); } return el; };
  for (const s of rep.sections) {
    const sh = h('h2.rp-s', {}, s.title); place(sh);
    for (const b of s.blocks) {
      const rows = b.rows.length ? b.rows : [[T.empty, ...b.head.slice(1).map(() => '')]];
      const title = h('h3.rp-b', {}, b.title, b.snap ? h('small', {}, ' · ' + T.snapshot) : null); place(title);
      let tb = tbl(b, []), tbody = tb.querySelector('tbody'); body.append(tb);
      if (bottom(pg, tb) > LIM) { tb.remove(); title.remove(); fresh(); body.append(title); tb = tbl(b, []); tbody = tb.querySelector('tbody'); body.append(tb); }
      for (const r of rows) { const tr = h('tr', {}, r.map(v => h('td', {}, num(v)))); tbody.append(tr);
        if (bottom(pg, tr) > LIM && tbody.children.length > 1) { tr.remove(); fresh(); const t2 = h('h3.rp-b', {}, `${b.title} (${T.cont})`); body.append(t2); tb = tbl(b, []); tbody = tb.querySelector('tbody'); body.append(tb); tbody.append(tr); } }
      if (b.note) { const n = h('div.rp-n', {}, b.note); body.append(n); if (bottom(pg, n) > LIM) { n.remove(); fresh(); body.append(n); } }
    }
  }
  pages.forEach((p, i) => p.querySelector('.pdf-f').textContent = `iSALES · ${i + 1} / ${pages.length}`);
  await new Promise(r => setTimeout(r, 150));
  const { jsPDF } = window.jspdf, doc = new jsPDF({ unit: 'px', format: [W, H], hotfixes: ['px_scaling'], compress: true });
  for (let k = 0; k < pages.length; k++) { const cv = await window.html2canvas(pages[k], { scale: 1.6, backgroundColor: '#ffffff', useCORS: true, logging: false }); if (k) doc.addPage([W, H]); doc.addImage(cv.toDataURL('image/jpeg', .9), 'JPEG', 0, 0, W, H); }
  root.remove(); return doc.output('blob');
}

export function reportsPage({ user }) {
  const T = R(), all = isAdmin(user) || user.role === 'manager', preview = h('div.rp-prev');
  const secs = SECTIONS().map(s => ({ ...s, items: s.items.filter(i => !i.all || all) }));
  const box = i => h('label.chk', {}, h('input', { type: 'checkbox', checked: sel.has(i.id), onchange: e => { e.target.checked ? sel.add(i.id) : sel.delete(i.id); } }), h('span', {}, T.it[i.id], i.snap || i.id === 'cLate' ? h('small.dim', {}, ' · ' + T.snapshot) : null));
  const setAll = (s, on) => { s.items.forEach(i => on ? sel.add(i.id) : sel.delete(i.id)); draw(); };
  const draw = () => {
    const periods = h('div.chips', {}, ...['w', 'm', 'custom', 'all'].map(k => h('button.pill.sm' + (range === k ? '.on' : ''), { onclick: () => { range = k; draw(); } }, T.r[k])),
      range === 'custom' ? [h('label', {}, T.from), h('input.numin.sm', { type: 'date', value: fFrom, onchange: e => { fFrom = e.target.value; } }), h('label', {}, T.to), h('input.numin.sm', { type: 'date', value: fTo, onchange: e => { fTo = e.target.value; } })] : null);
    const emps = all ? h('label.f', {}, T.emp, h('select.dsel.sm', { onchange: e => { fEmp = e.target.value; } }, h('option', { value: '' }, T.allEmp), db.users.filter(u => !u.superAdmin).map(u => h('option', { value: u.id, selected: u.id === fEmp }, u.name)))) : null;
    const cards = secs.map(s => h('div.card2.rp-sec', {}, h('div.rp-sh', {}, h('h4', {}, T.sec[s.id]), h('span.grow'), h('button.linkbtn', { onclick: () => setAll(s, true) }, T.selAll), h('button.linkbtn', { onclick: () => setAll(s, false) }, T.selNone)), h('div.chks', {}, s.items.map(box))));
    const go = async (kind) => {
      if (!sel.size || !secs.some(s => s.items.some(i => sel.has(i.id)))) return toast(T.none, true);
      if (range === 'custom' && fFrom && fTo && fFrom > fTo) return toast(lg() === 'en' ? 'The start date is after the end date' : 'تاريخ البداية بعد تاريخ النهاية', true);
      toast(T.busy);
      try { const rep = await buildReport(user), stamp = toInputDate(Date.now());
        if (kind === 'show') { renderPrev(rep); preview.scrollIntoView?.({ behavior: 'smooth', block: 'start' }); }
        else if (kind === 'xls') download(toExcel(rep), `iSALES-report-${stamp}.xlsx`);
        else download(await toPdf(rep), `iSALES-report-${stamp}.pdf`);
      } catch (e) { console.error(e); toast(T.fail, true); }
    };
    root.replaceChildren(h('div.sub', {}, T.intro), h('div.sub.dim', {}, all ? T.scopeAll : T.scopeOwn), h('div.card2', {}, h('h4', {}, T.period), periods, emps), ...cards,
      h('div.chips.rp-go', {}, h('button.btn.primary', { onclick: () => go('show') }, T.show), h('button.btn', { onclick: () => go('pdf') }, T.pdf), h('button.btn', { onclick: () => go('xls') }, T.xls)), preview);
  };
  const renderPrev = rep => preview.replaceChildren(h('div.card2', {}, h('h4', {}, `${T.rTitle} · ${rep.meta.period}`), h('div.sub.dim', {}, `${T.emp}: ${rep.meta.who} · ${T.created}: ${fmtDate(rep.meta.at, true)}`)),
    ...rep.sections.map(s => h('div.card2', {}, h('h4', {}, s.title), ...s.blocks.map(b => h('div.rp-blk', {}, h('h5', {}, b.title, b.snap ? h('small.dim', {}, ' · ' + T.snapshot) : null),
      b.rows.length ? h('div.rp-wrap', {}, tbl(b, b.rows)) : h('div.sub.dim', {}, T.empty), b.note ? h('div.sub.dim', {}, b.note) : null)))));
  const root = h('div.cpage.reports', {}); draw(); return root;
}
