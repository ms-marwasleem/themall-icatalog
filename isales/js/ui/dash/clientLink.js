import { h } from '../dom.js';
import { db } from '../../data/db.js';
import { getLang } from '../../i18n.js';
import { norm } from '../../core/text.js';
import { formDlg, toast } from '../dialog.js';
import { store, refresh, editClient, serverMode } from '../../clients.js';

const L = {
  ar: { title: 'ربط الوحدة بعميل؟', note: (c, s) => `تم تغيير حالة الوحدة ${c} إلى «${s}». اختر العميل لربطها به وتحديث حالته، أو تخطَّ.`, ph: 'ابحث بالاسم أو رقم الهاتف…', skip: 'تخطي', none: 'لا يوجد عملاء مطابقون', ok: 'تم ربط الوحدة بالعميل ✓', st: { reserved: 'حجز', sold: 'تم البيع' } },
  en: { title: 'Link the unit to a client?', note: (c, s) => `Unit ${c} is now “${s}”. Pick the client to link it to (his status is updated too), or skip.`, ph: 'Search by name or phone…', skip: 'Skip', none: 'No matching clients', ok: 'Unit linked to the client ✓', st: { reserved: 'Reserved', sold: 'Sold' } }
};
const digits = v => String(v || '').replace(/[٠-٩]/g, c => c.charCodeAt(0) - 1632).replace(/\D/g, '');

/** After a unit became reserved / sold: offer to link it to a client (searchable by name, phone or email as the user types). Skipping is allowed. */
export async function askLinkClient(user, code, status) {
  if (!serverMode() || !['reserved', 'sold'].includes(status)) return;
  const T = L[getLang() === 'en' ? 'en' : 'ar']; if (!store.loaded) await refresh();
  const dbtn = h('div.clist'), box = h('div.cpick', {}, h('input.numin', { type: 'search', placeholder: T.ph, autocomplete: 'off', dir: 'auto', onkeydown: e => e.stopPropagation(), oninput: e => paint(e.target.value) }), dbtn);
  let closeDlg;
  const paint = q => {
    const nq = norm(q || ''), dq = digits(q), list = store.list.filter(c => !q || norm(c.name || '').includes(nq) || (dq.length >= 3 && [c.phone, ...(c.phones || [])].some(p => digits(p).includes(dq))) || [c.email, ...(c.emails || [])].some(m => m && norm(m).includes(nq))).slice(0, 30);
    dbtn.replaceChildren(...(list.length ? list.map(c => h('button.cs', { type: 'button', onclick: async () => { closeDlg?.(); const r = await editClient(user, c, { unit: code, status }); r.err ? toast(r.err, true) : toast(T.ok); } }, h('b', {}, c.name || '—'), h('small', {}, [c.phone, c.email].filter(Boolean).join(' · ')))) : [h('div.sub.dim', {}, T.none)]));
  };
  paint('');
  closeDlg = formDlg(T.title, [{ key: 'x', type: 'info', label: '', value: box, noFocus: true }], null, { cancelLabel: T.skip, note: T.note(code, T.st[status]) });
}
