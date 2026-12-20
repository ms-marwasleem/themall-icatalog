import { h } from './dom.js';
import { t } from '../i18n.js';
import { data, saveUsers, saveDefaultPlan } from '../store.js';
import { planOf } from './planinfo.js';

const STATUSES = ['available', 'reserved', 'sold'];
const planName = p => p.kind === 'cash' ? t().cash : t().years(p.years);
/** Admin dashboard (inside the tool): employees + permissions, default plan, registered plans, unit management. Mock persistence = localStorage. */
export function adminDashboard() {
  const T = t(); let tab = 'emp';
  const body = h('div.adm-body'), tabs = h('div.chips.adm-tabs');
  const empTab = () => data.users.filter(u => u.role !== 'admin').map(u => {
    const chip = (on, label, fn) => h('button.pill' + (on ? '.on' : ''), { onclick: () => { fn(); saveUsers(); draw(); } }, label);
    return h('div.emp', {}, h('div.eh', {}, h('b', {}, u.name), h('span.sub', {}, `${T.roleName[u.role]} · @${u.username}`)),
      h('div.sub', {}, T.permStatuses), h('div.chips', {}, STATUSES.map(s => chip(u.perms.statuses.includes(s), T.fst[s], () => { const l = u.perms.statuses; l.includes(s) ? l.splice(l.indexOf(s), 1) : l.push(s); }))),
      h('div.chips', {}, chip(u.perms.editArea, T.permArea, () => u.perms.editArea = !u.perms.editArea), chip(u.perms.customPlan, T.permCustom, () => u.perms.customPlan = !u.perms.customPlan)),
      h('label.disc', {}, h('span', {}, T.maxDiscount), h('input.numin', { type: 'text', inputmode: 'numeric', value: String(u.perms.maxDiscountPct), onchange: e => { u.perms.maxDiscountPct = Math.max(0, Math.min(100, +e.target.value.replace(/[^\d.]/g, '') || 0)); e.target.value = u.perms.maxDiscountPct; saveUsers(); } })));
  });
  const plansTab = () => [h('div.sub', {}, T.defaultPlanHint),
    h('div.plist', {}, data.project.plans.map(p => h('div.prow' + (data.project.defaultPlanId === p.id ? '.on' : ''), {}, h('div', {}, h('b', {}, planName(p)), h('span.sub', {}, p.kind === 'cash' ? T.discount(p.discountPct) : T.downPct(p.down))),
      data.project.defaultPlanId === p.id ? h('span.pill.on', {}, T.isDefault + ' ✓') : h('button.pill', { onclick: () => { saveDefaultPlan(p.id); draw(); } }, T.defaultPlan))))];
  const unitsTab = () => import('./account.js').then(m => m.unitsEditor(data.user));
  async function draw() {
    tabs.replaceChildren(...[['emp', T.tabEmployees], ['plans', T.tabPlans], ['units', T.tabUnits]].map(([k, l]) => h('button.pill' + (tab === k ? '.on' : ''), { onclick: () => { tab = k; draw(); } }, l)));
    body.replaceChildren(...[].concat(tab === 'emp' ? empTab() : tab === 'plans' ? plansTab() : await unitsTab()));
  }
  draw();
  return [h('div.ph', {}, h('h2', {}, T.adminDash)), tabs, body];
}
