import { h } from '../dom.js';
import { frame } from './layout.js';
import { dtable } from './table.js';
import { dt } from './dt.js';
import { db, userById } from '../../data/db.js';
import { getLang } from '../../i18n.js';
import { fmtDate } from '../../core/date.js';
import { toast, ask } from '../dialog.js';
import { whatsappUrl } from '../phone.js';
import { xlsx, download } from '../xlsx.js';
import { toInputDate } from '../../core/date.js';
import { inq, onInquiries, refreshInquiries, takeInquiry } from '../../inquiries.js';
import { v } from '../palette.js';
import { alertDot } from './alerts.js';
import { setWantedClient, nav } from './dashnav.js';
import { phoneCell2 } from './phonecell.js';
import { withCount } from '../../core/format.js';

const L = {
  ar: { title: 'طلبات المعاينة والاتصال', hintRep: 'طلبات وردت من iCATALOG. أول موظف يتولّى الطلب يُسجَّل باسمه ويختفي من عند بقية الموظفين.', hintMgr: 'تقرير بكل الطلبات الواردة من iCATALOG ومن تولّى الرد عليها. الطلبات تُوجَّه إلى الموظفين فقط.',
    all: 'الكل', new: 'جديد', done: 'تم الرد', general: 'طلب عام', date: 'التاريخ', unit: 'الوحدة', client: 'العميل', phone: 'الهاتف', email: 'البريد الإلكتروني', msg: 'الاستفسار', status: 'الحالة', by: 'بواسطة', take: 'سأتعامل مع الطلب', doneBy: n => `تم الرد بواسطة ${n}`, you: 'أنت',
    taken: n => `سبقك إلى هذا الطلب ${n}`, ok: 'تم تسجيل الطلب باسمك وأُضيف العميل إلى قائمتك', empty: 'لا توجد طلبات.', load: 'جارٍ التحميل...', offline: 'يلزم الاتصال بالإنترنت لتولّي الطلب.', total: 'إجمالي الطلبات', pending: 'بانتظار الرد', answered: 'تم الرد', export: 'تصدير Excel', wa: 'واتساب', call: 'اتصال', needServer: 'تتوفر الطلبات عند الدخول بحساب حقيقي.' },
  en: { title: 'Viewing & call requests', hintRep: 'Requests sent from iCATALOG. The first employee to take one is recorded and it disappears for the others.', hintMgr: 'Report of every request from iCATALOG and who answered it. Requests go to employees only.',
    all: 'All', new: 'New', done: 'Answered', general: 'General request', date: 'Date', unit: 'Unit', client: 'Client', phone: 'Phone', email: 'E-mail', msg: 'Message', status: 'Status', by: 'By', take: "I'll handle it", doneBy: n => `Answered by ${n}`, you: 'you',
    taken: n => `${n} took this request first`, ok: 'Request recorded under your name; the client was added to your list', empty: 'No requests.', load: 'Loading...', offline: 'You need to be online to take a request.', total: 'Total requests', pending: 'Waiting', answered: 'Answered', export: 'Export Excel', wa: 'WhatsApp', call: 'Call', needServer: 'Requests are available with a real account.' }
};

/** Employees: open requests to take. Admin / managers: the report (read only). */
export function inquiriesPage({ user }) {
  const T = L[getLang() === 'en' ? 'en' : 'ar'], rep = user.role === 'rep';
  let f = rep ? 'new' : 'all', mtable = null;
  const root = h('div.cpage', {}, h('div.sub.dim', {}, T.load));
  const nm = id => userById(id)?.name || '—';
  const draw = () => {
    if (!document.contains(root) && root.dataset.drawn) return;
    root.dataset.drawn = '1';
    const all = inq.list, rows = all.filter(x => f === 'all' || x.status === f);
    const nNew = all.filter(x => x.status === 'new').length, nDone = all.length - nNew;
    const chip = (k, label, n) => h('button.pill' + (f === k ? '.on' : ''), { onclick: () => { f = k; draw(); } }, ...(k === 'new' && rep ? [label + ' ', alertDot('inquiries', user) || `(${n})`] : [withCount(label, n)]));
    const unitCell = x => x.unit ? h('b.num', {}, x.unit) : h('span.dim', {}, T.general);
    const stateCell = x => x.status === 'new' ? h('span.pill.sm', { style: { '--sc': v('viz-gold') } }, T.new) : h('span.pill.sm', { style: { '--sc': v('viz-green') } }, T.doneBy(x.mine ? T.you : x.by));
    const take = async x => { const r = await takeInquiry(x.id); if (r.status === 0) toast(T.offline, true); else if (r.err === 'taken') toast(T.taken(r.by), true); else if (r.err) toast(r.err, true); else toast(T.ok); };
    const exportXlsx = () => { const data = all.map(x => [fmtDate(x.created, true), x.unit || T.general, x.name, x.phone, x.email, x.msg, x.status === 'new' ? T.new : T.done, x.by || '']);
      download(xlsx([[T.date, T.unit, T.client, T.phone, T.email, T.msg, T.status, T.by], ...data], T.title, getLang() !== 'en'), `catalog-requests-${toInputDate(Date.now())}.xlsx`); };
    const openClient = x => { if (!x.client_id) return; setWantedClient(x.client_id); nav.go?.('clients'); };
    const card = x => h('div.apr' + (x.client_id ? '.clk' : ''), { onclick: e => { if (!e.target.closest('button,a')) openClient(x); } }, h('div.ah', {}, unitCell(x), stateCell(x), h('span.sub', {}, fmtDate(x.created, true))),
      h('div', {}, h('b', {}, x.name), ' · ', h('a.tel', { href: 'tel:' + x.phone, dir: 'ltr' }, x.phone), x.email ? h('span.dim', { dir: 'ltr' }, ' · ' + x.email) : null),
      x.msg ? h('div.sub', {}, x.msg) : null,
      h('div.acts.end', {}, x.status === 'new' ? h('button.btn.primary.sm', { onclick: () => take(x) }, T.take) : null,
        h('a.btn.sm', { href: 'tel:' + x.phone }, T.call), h('a.btn.sm', { href: whatsappUrl(x.phone, ''), target: '_blank', rel: 'noopener' }, T.wa)));
    const cols = [{ key: 'created', label: T.date, type: 'ro', get: x => fmtDate(x.created, true), sort: x => x.created, w: '14rem' }, { key: 'unit', label: T.unit, type: 'node', ftext: x => x.unit || T.general, sort: x => x.unit || '', render: unitCell, w: '9rem' },
      { key: 'name', label: T.client, type: 'ro', w: '13rem' }, { key: 'phone', label: T.phone, type: 'node', ftext: x => x.phone, render: x => phoneCell2(x.phone), w: 'max(29rem,290px)' }, { key: 'msg', label: T.msg, type: 'ro', get: x => x.msg || '—', w: '22rem' },
      { key: 'status', label: T.status, type: 'node', render: stateCell, sort: x => x.status, fval: x => x.status, ftext: x => x.status === 'new' ? T.new : T.done, fopts: () => [{ value: 'new', label: withCount(T.new, nNew) }, { value: 'done', label: withCount(T.done, nDone) }], w: '11rem' }];
    const table = () => { if (!mtable) { mtable = dtable({ cols, rows: () => inq.list, count: n => String(n) }); mtable.querySelector('table.dt')?.classList.add('rowopen'); mtable.addEventListener('click', e => { const tr = e.target.closest('tbody tr[data-id]'); if (!tr || e.target.closest('button,a,input,select,textarea,label')) return; const x = inq.list.find(q => q.id === tr.dataset.id); if (x) openClient(x); }); } else mtable.refresh(); return mtable; };
    root.replaceChildren(...frame(dt().tabs.inquiries, [rep ? h('div.chips', {}, chip('all', T.all, all.length), chip('new', T.new, nNew), chip('done', T.done, nDone)) : null].filter(Boolean), [
      !inq.loaded && !all.length ? h('div.sub.dim', {}, inq.error ? T.needServer : T.load) : !(rep ? rows : all).length ? h('div.sub.dim', {}, T.empty) : rep ? h('div.apprs', {}, rows.slice(0, 200).map(card)) : table()], rep ? T.hintRep : T.hintMgr, rep ? null : h('button.btn.sm', { type: 'button', onclick: exportXlsx }, T.export)));
  };
  const off = onInquiries(() => { if (!document.contains(root)) return off(); draw(); });
  draw(); refreshInquiries();
  return root;
}
