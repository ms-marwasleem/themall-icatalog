import { h } from '../dom.js';
import { db, updateUnit, can } from '../../data/db.js';
import { getLang } from '../../i18n.js';
import { norm } from '../../core/text.js';
import { formDlg, toast } from '../dialog.js';
import { store, refresh, editClient, addClient, serverMode } from '../../clients.js';
import { saleDlg } from './sale.js';
import { errMsg } from './dt.js';

/* The two ways a unit and a client get linked: (1) the client's stage becomes «reserved» / «sold»  -> pick the unit;  (2) the unit becomes reserved / sold  -> pick the client.
   Both end in the same state: unit status (+ sale record when sold), client stage, the client's linked unit, log entries. */
const L = {
  ar: { pickUnit: { reserved: 'أي وحدة حجزها العميل؟', sold: 'أي وحدة تعاقد عليها العميل؟' }, unitNote: n => `العميل: ${n}`, unitPh: 'ابحث برقم الوحدة…', noUnits: 'لا توجد وحدات مناسبة', interest: 'وحدات اهتمام العميل', rest: 'باقي الوحدات',
    pickClient: { reserved: 'لمن حُجزت الوحدة؟', sold: 'لمن بيعت الوحدة؟' }, clientNote: (c, s) => `الوحدة ${c} أصبحت «${s}». اختر العميل أو أضف عميلًا جديدًا، أو تخطَّ.`, cPh: 'ابحث بالاسم أو الهاتف أو البريد…', none: 'لا يوجد عملاء مطابقون', skip: 'تخطي', add: '+ عميل جديد', newT: 'عميل جديد', name: 'الاسم', phone: 'الهاتف', email: 'البريد الإلكتروني', need: 'أدخل الاسم، ثم رقم الهاتف أو البريد الإلكتروني',
    st: { reserved: 'حجز', sold: 'بيع' }, stName: { reserved: 'محجوزة', sold: 'مباعة' }, ok: 'تم تحديث الوحدة والعميل ✓', noPerm: 'لا تملك صلاحية تغيير حالة الوحدة إلى هذه الحالة', unitTaken: 'هذه الوحدة غير متاحة' },
  en: { pickUnit: { reserved: 'Which unit did the client reserve?', sold: 'Which unit did the client sign for?' }, unitNote: n => `Client: ${n}`, unitPh: 'Search by unit number…', noUnits: 'No suitable units', interest: 'Units the client is interested in', rest: 'Other units',
    pickClient: { reserved: 'Who reserved the unit?', sold: 'Who bought the unit?' }, clientNote: (c, s) => `Unit ${c} is now “${s}”. Pick the client, add a new one, or skip.`, cPh: 'Search by name, phone or e-mail…', none: 'No matching clients', skip: 'Skip', add: '+ New client', newT: 'New client', name: 'Name', phone: 'Phone', email: 'E-mail', need: 'Enter a name and a phone or e-mail',
    st: { reserved: 'Reserved', sold: 'Sold' }, stName: { reserved: 'reserved', sold: 'sold' }, ok: 'Unit and client updated ✓', noPerm: 'You may not set the unit to this status', unitTaken: 'This unit is not available' }
};
const Lg = () => L[getLang() === 'en' ? 'en' : 'ar'];
const digits = v => String(v || '').replace(/[٠-٩]/g, c => c.charCodeAt(0) - 1632).replace(/\D/g, '');
/** A list with a search box; resolves with the picked value. Cancel resolves with undefined (the whole flow stops). `skip` adds a skip button that resolves with null. */
function pickDlg(title, note, ph, render, { skip, extra } = {}) {
  const T = Lg();
  return new Promise(res => {
    const list = h('div.clist'), box = h('div.cpick', {}, h('input.numin', { type: 'search', placeholder: ph, autocomplete: 'off', dir: 'auto', onkeydown: e => e.stopPropagation(), oninput: e => paint(e.target.value) }), extra || null, list);
    let close, picked = false; const paint = q => list.replaceChildren(...render(q, v => { picked = true; close?.(); res(v); }));
    paint('');
    const fin = v => { picked = true; res(v); };
    close = formDlg(title, [{ key: 'x', type: 'info', label: '', value: box, noFocus: true }], null, { cancelLabel: skip ? T.skip : undefined, note, onCancel: () => { if (!picked) res(undefined); } });
    if (skip) { const b = [...document.querySelectorAll('.dlg.form .btn-row .btn')].pop(); b?.addEventListener('click', () => fin(null), true); }
  });
}
const clientMatch = (c, q) => { const nq = norm(q || ''), dq = digits(q); return !q || norm(c.name || '').includes(nq) || (dq.length >= 3 && [c.phone, ...(c.phones || [])].some(p => digits(p).includes(dq))) || [c.email, ...(c.emails || [])].some(m => m && norm(m).includes(nq)); };

/** Dialog to add a new client on the spot; resolves with the created client row (from the refreshed list). */
function newClientDlg(user, status) {
  const T = Lg();
  return new Promise(res => formDlg(T.newT, [{ key: 'name', label: T.name, type: 'text', value: '' }, { key: 'phone', label: T.phone, type: 'text', value: '', dir: 'ltr' }, { key: 'email', label: T.email, type: 'text', value: '', dir: 'ltr' }],
    v => { if (!v.name.trim() || (!v.phone.trim() && !v.email.trim())) return T.need;
      addClient(user, { name: v.name.trim(), phone: v.phone.trim(), email: v.email.trim(), status }).then(async r => { if (r.err) { toast(errMsg(r.err), true); return; } await refresh(); res(store.list.find(c => c.id === r.id) || null); }); }, { okLabel: Lg().add.replace('+ ', ''), onCancel: () => res(undefined) }));
}
/** Which client is the unit for? Resolves with a client row, or null (skipped). */
export async function pickClient(user, code, status) {
  const T = Lg(); if (!store.loaded) await refresh();
  const addBtn = h('button.btn.sm', { type: 'button' }, T.add);
  const p = pickDlg(T.pickClient[status], T.clientNote(code, T.st[status]), T.cPh, (q, pick) => {
    addBtn.onclick = async () => { const c = await newClientDlg(user, status); if (c) pick(c); };
    const m = store.list.filter(c => clientMatch(c, q)).slice(0, 30);
    return m.length ? m.map(c => h('button.cs', { type: 'button', onclick: () => pick(c) }, h('b', {}, c.name || '—'), h('small', {}, [c.phone, c.email].filter(Boolean).join(' · ')))) : [h('div.sub.dim', {}, T.none)];
  }, { skip: true, extra: addBtn });
  return p;
}
/** Which unit did the client reserve / sign for? Resolves with the unit code. */
export function pickUnit(c, to) {
  const T = Lg(), interest = new Set([c.unit, ...(c.sent_codes || [])].filter(Boolean));
  return pickDlg(T.pickUnit[to], T.unitNote(c.name || c.phone), T.unitPh, (q, pick) => {
    const nq = norm(q || ''), all = Object.values(db.units).filter(u => u.status !== 'sold' && (u.status === 'available' || u.code === c.unit || (to === 'sold' && !store.list.some(x => x.unit === u.code && x.id !== c.id))) && (!q || norm(u.code).includes(nq)));
    const row = u => h('button.cs', { type: 'button', onclick: () => pick(u.code) }, h('b', {}, u.code), h('small', {}, `${u.area} م²`));
    const a = all.filter(u => interest.has(u.code)), b = all.filter(u => !interest.has(u.code)).slice(0, 60);
    if (!a.length && !b.length) return [h('div.sub.dim', {}, T.noUnits)];
    return [...(a.length ? [h('div.sub.dim', {}, T.interest), ...a.map(row)] : []), ...(b.length ? [h('div.sub.dim', {}, T.rest), ...b.map(row)] : [])];
  });
}
const apply = async (user, c, code, to, sale) => {
  const T = Lg(), u = db.units[code]; if (!u) return toast(T.unitTaken, true);
  if (!can(user, 'status:' + to)) return toast(T.noPerm, true);
  const r = updateUnit(user, code, { status: to, ...(to === 'sold' ? { sale: sale ? { ...sale, ...(c ? { client: { id: c.id, name: c.name || c.phone } } : {}) } : null } : {}) }, u.rev);
  if (r.err) return toast(errMsg(r.err), true); if (r.conflict) return;
  if (c) { const e = await editClient(user, c, { status: to, unit: code }, 'client.status'); if (e.err) return toast(errMsg(e.err), true); }
  toast(T.ok);
};
/** A client's stage was set to «reserved» / «sold»: pick the unit (+ sale details for a sale), then update unit and client together. */
export async function clientToUnit(user, c, to) {
  const T = Lg(); if (!can(user, 'status:' + to)) { toast(T.noPerm, true); return false; }
  const code = await pickUnit(c, to); if (!code) return false; const u = db.units[code]; const sale = to === 'sold' ? await saleDlg(user, u, u.status === 'sold' ? u.sale : null) : null; if (to === 'sold' && !sale) return false;
  await apply(user, c, code, to, sale); return true;
}
/** A unit was set to reserved / sold in the units table (already confirmed): sale details for a sale, then the client (existing / new / skip). */
export async function unitToClient(user, u, to) {
  const sale = to === 'sold' ? await saleDlg(user, u, null) : null; if (to === 'sold' && !sale) return false;
  const c = serverMode() ? await pickClient(user, u.code, to) : null; if (c === undefined) return false;
  await apply(user, c, u.code, to, sale); return true;
}
