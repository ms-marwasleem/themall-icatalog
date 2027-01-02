import { h } from '../dom.js';
import { frame } from './layout.js';
import { dtable } from './table.js';
import { dt, errMsg } from './dt.js';
import { db, userById } from '../../data/db.js';
import { getLang } from '../../i18n.js';
import { fmtDate } from '../../core/date.js';
import { toast, choiceDlg } from '../dialog.js';
import { xlsx, download } from '../xlsx.js';
import { toInputDate } from '../../core/date.js';
import { inq, onInquiries, refreshInquiries, assignInquiry, saveInqSettings, deleteInquiry } from '../../inquiries.js';
import { rowActions } from './actionmenu.js';
import { alertDot, alertName } from './alerts.js';
import { v } from '../palette.js';
import { openClientCard } from './clients.js';
import { phoneCell2 } from './phonecell.js';
import { withCount } from '../../core/format.js';

const L = {
  ar: { hint: 'الطلبات الواردة من iCATALOG. وزّع كل طلب على موظف ليُضاف العميل إلى قائمته.',
    all: 'الكل', new: 'جديد', done: 'تم التوزيع', general: 'طلب عام', date: 'التاريخ', unit: 'الوحدة', client: 'العميل', phone: 'الهاتف', email: 'البريد الإلكتروني', msg: 'الاستفسار', status: 'الحالة', by: 'الموظف', act: 'الإجراءات', give: 'وزّع على موظف', givenTo: n => `وُزّع على ${n}`, pick: 'اختر الموظف',
    taken: n => `سبق توزيع هذا الطلب على ${n}`, ok: n => `أُضيف العميل إلى قائمة ${n} وتم إشعاره`, empty: 'لا توجد طلبات.', delTitle: 'حذف الطلب', delMsg: n => `سيُحذف طلب «${n}». لا يُحذف العميل الذي أُنشئ منه إن وُجد. هل أنت متأكد؟`, load: 'جارٍ التحميل...', offline: 'يلزم الاتصال بالإنترنت لتوزيع الطلب.', export: 'تصدير Excel', needServer: 'تتوفر الطلبات عند الدخول بحساب حقيقي.',
    modeT: 'طريقة التوزيع', manual: 'يدوي', auto: 'تلقائي بالترتيب', scopeT: 'التوزيع على', scopeAll: 'كل المندوبين', scopePick: 'موظفين محددين', noneInPool: 'اختر موظفًا واحدًا على الأقل.' },
  en: { hint: 'Requests sent from iCATALOG. Give each one to an employee so the client is added to his list.',
    all: 'All', new: 'New', done: 'Distributed', general: 'General request', date: 'Date', unit: 'Unit', client: 'Client', phone: 'Phone', email: 'E-mail', msg: 'Message', status: 'Status', by: 'Employee', act: 'Actions', give: 'Give to an employee', givenTo: n => `Given to ${n}`, pick: 'Choose the employee',
    taken: n => `This request was already given to ${n}`, ok: n => `The client was added to ${n}'s list and he was notified`, empty: 'No requests.', delTitle: 'Delete request', delMsg: n => `The request of “${n}” will be deleted. A client already created from it is not deleted. Sure?`, load: 'Loading...', offline: 'You need to be online to distribute a request.', export: 'Export Excel', needServer: 'Requests are available with a real account.',
    modeT: 'Distribution', manual: 'Manual', auto: 'Automatic, in turn', scopeT: 'Give to', scopeAll: 'All sales reps', scopePick: 'Selected employees', noneInPool: 'Choose at least one employee.' }
};

/** Catalog requests: admin and employees with the «viewCatalog» permission. Each request is given to an employee (by hand, or automatically in rotation); only then does the client exist, in that employee's list. */
export function inquiriesPage({ user }) {
  const T = L[getLang() === 'en' ? 'en' : 'ar'];
  let mtable = null;
  const root = h('div.cpage', {}, h('div.sub.dim', {}, T.load));
  const nm = id => inq.staff.find(u => u.id === id)?.name || userById(id)?.name || '—';
  const draw = () => {
    if (!document.contains(root) && root.dataset.drawn) return;
    root.dataset.drawn = '1';
    const all = inq.list, nNew = all.filter(x => x.status === 'new').length, nDone = all.length - nNew, st = inq.settings;
    const unitCell = x => x.unit ? h('b.num', {}, x.unit) : h('span.dim', {}, T.general);
    const stateCell = x => x.status === 'new' ? h('span.pill.sm', { style: { '--sc': v('viz-gold') } }, T.new) : h('span.pill.sm', { style: { '--sc': v('viz-green') } }, T.givenTo(x.by || '—'));
    const give = x => choiceDlg(T.pick, inq.staff.map(u => ({ label: u.name, value: u.id })), async uid => { const r = await assignInquiry(x.id, uid); if (r.status === 0) toast(T.offline, true); else if (r.err === 'taken') toast(T.taken(r.by), true); else if (r.err) toast(errMsg(r.err), true); else toast(T.ok(nm(uid))); });
    const exportXlsx = () => { const data = all.map(x => [fmtDate(x.created, true), x.unit || T.general, x.name, x.phone, x.email, x.msg, x.status === 'new' ? T.new : T.done, x.by || '']);
      download(xlsx([[T.date, T.unit, T.client, T.phone, T.email, T.msg, T.status, T.by], ...data], dt().tabs.inquiries, getLang() !== 'en'), `catalog-requests-${toInputDate(Date.now())}.xlsx`); };
    const openClient = x => { if (x.client_id) openClientCard(user, x.client_id); };
    const cols = [{ key: 'created', label: T.date, type: 'ro', get: x => fmtDate(x.created, true), sort: x => x.created, w: '14rem' }, { key: 'unit', label: T.unit, type: 'node', ftext: x => x.unit || T.general, sort: x => x.unit || '', render: unitCell, w: '9rem' },
      { key: 'name', label: T.client, type: 'ro', w: '13rem' }, { key: 'phone', label: T.phone, type: 'node', ftext: x => x.phone, render: x => phoneCell2(x.phone), w: 'max(29rem,290px)' }, { key: 'msg', label: T.msg, type: 'ro', get: x => x.msg || '—', w: '22rem' },
      { key: 'status', label: T.status, type: 'node', render: stateCell, sort: x => x.status, fval: x => x.status, ftext: x => x.status === 'new' ? T.new : T.done, fopts: () => [{ value: 'new', label: withCount(T.new, nNew) }, { value: 'done', label: withCount(T.done, nDone) }], w: '14rem' },
      { key: 'act', label: T.act, type: 'node', nofilter: true, w: '18rem', render: x => rowActions([x.status === 'new' && { label: T.give, onclick: () => give(x) }], { what: x.name || x.phone, title: T.delTitle, msg: T.delMsg(x.name || x.phone), run: () => deleteInquiry(user, x).then(r => r.status === 0 ? toast(T.offline, true) : r.err ? toast(errMsg(r.err), true) : null) }) }];
    const table = () => { if (!mtable) { mtable = dtable({ cols, rows: () => inq.list, count: n => String(n) }); mtable.querySelector('table.dt')?.classList.add('rowopen'); mtable.addEventListener('click', e => { const tr = e.target.closest('tbody tr[data-id]'); if (!tr || e.target.closest('button,a,input,select,textarea,label')) return; const x = inq.list.find(q => q.id === tr.dataset.id); if (x) openClient(x); }); } else mtable.refresh(); return mtable; };
    const save = async patch => { const nx = { ...st, ...patch }; if (nx.mode === 'auto' && nx.scope === 'pick' && !nx.ids.length) { toast(T.noneInPool, true); return; } const r = await saveInqSettings(nx); if (r.status === 0) toast(T.offline, true); else if (r.err) toast(errMsg(r.err), true); };
    const opt = (on, label, fn) => h('button.pill.sm' + (on ? '.on' : ''), { type: 'button', onclick: fn }, label);
    const pool = st.mode === 'auto' && st.scope === 'pick' ? h('div.chips', {}, inq.staff.map(u => h('label.chk', {}, h('input', { type: 'checkbox', checked: st.ids.includes(u.id), onchange: e => save({ ids: e.target.checked ? [...new Set([...st.ids, u.id])] : st.ids.filter(i => i !== u.id) }) }), h('span', {}, u.name)))) : null;
    const setup = h('div.card2.inqset', {}, h('h4', {}, T.modeT), h('div.chips', {}, opt(st.mode === 'manual', T.manual, () => save({ mode: 'manual' })), opt(st.mode === 'auto', T.auto, () => save({ mode: 'auto' }))),
      st.mode === 'auto' ? h('div.inqscope', {}, h('div.sub', {}, T.scopeT), h('div.chips', {}, opt(st.scope === 'all', T.scopeAll, () => save({ scope: 'all' })), opt(st.scope === 'pick', T.scopePick, () => save({ scope: 'pick' })))) : null, pool);
    const oldN = all.filter(x => x.status === 'new' && Date.now() - x.created > 864e5).length;
    root.replaceChildren(...frame(dt().tabs.inquiries, [], [setup, oldN ? h('div.warnline', {}, alertName('inqOld'), alertDot('inqOld', user)) : null,
      !inq.loaded && !all.length ? h('div.sub.dim', {}, inq.error ? T.needServer : T.load) : !all.length ? h('div.sub.dim', {}, T.empty) : table()], T.hint, h('button.btn.sm', { type: 'button', onclick: exportXlsx }, T.export)));
  };
  const off = onInquiries(() => { if (!document.contains(root)) return off(); draw(); });
  draw(); refreshInquiries();
  return root;
}
