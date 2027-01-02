import { h } from '../dom.js';
import { dt } from './dt.js';
import { getLang } from '../../i18n.js';
import { PERM_GROUPS, effPerms } from '../../core/permissions.js';

const L = {
  ar: { title: 'صلاحياتي', none: 'لا توجد صلاحيات إضافية على حسابك.', statuses: 'تغيير حالة الوحدة إلى', disc: 'الحد الأقصى للخصم', st: { available: 'متاح', reserved: 'محجوز', sold: 'مباع' } },
  en: { title: 'My permissions', none: 'Your account has no extra permissions.', statuses: 'Change a unit’s status to', disc: 'Maximum discount', st: { available: 'Available', reserved: 'Reserved', sold: 'Sold' } }
};
/** «صلاحياتي»: what the signed-in employee may do, grouped like the admin's permission dialog, in paragraph-size text (the admin has everything, so no card for him). */
export function myPermsCard({ user }) {
  if (user.role === 'admin') return null;
  const T = L[getLang() === 'en' ? 'en' : 'ar'], E = dt().emp, p = effPerms(user);
  const groups = PERM_GROUPS.map(g => ({ id: g.id, items: g.keys.filter(k => p[k]).map(k => E.pk[k]).filter(Boolean) }));
  const units = groups.find(g => g.id === 'units'); if (p.statuses?.length) units.items.unshift(`${T.statuses}: ${p.statuses.map(s => T.st[s]).join(' · ')}`);
  const prices = groups.find(g => g.id === 'prices'); if (p.maxDiscountPct > 0) prices.items.push(`${T.disc}: ${p.maxDiscountPct}%`);
  const shown = groups.filter(g => g.items.length);
  return h('div.card2.myperms', {}, h('h4', {}, T.title), ...(shown.length ? shown.map(g => h('div.mp-g', {}, h('div.mp-h', {}, E.pgTitle[g.id]), h('ul', {}, ...g.items.map(x => h('li', {}, x))))) : [h('p.sub.dim', {}, T.none)]));
}
