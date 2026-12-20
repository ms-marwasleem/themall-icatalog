import { h } from './dom.js';
import { t } from '../i18n.js';
import { data, emit } from '../store.js';
import { allowedStatuses } from '../core/permissions.js';
import { confirmDlg, choiceDlg } from './dialog.js';
import { adminDashboard } from './admin.js';

const STATUSES = ['available', 'reserved', 'sold'];
/** Unit list with safe editing: status changes go through "change status" -> pick -> confirm; area (if permitted) is a field that asks for confirmation. */
export function unitsEditor(user) {
  const T = t(), allowed = allowedStatuses(user); let floor = data.project.floors[0].code;
  const list = h('div.ulist'), canArea = !!user.perms.editArea;
  const changeStatus = u => choiceDlg(`${u.code} · ${T.pickStatus}`, STATUSES.filter(s => s !== u.status).map(s => ({ label: T.fst[s], value: s, disabled: !allowed.includes(s), cls: 'st-' + s })),
    to => confirmDlg(T.confirmStatusTitle, T.confirmStatusMsg(u.code, T.fst[u.status], T.fst[to]), () => { u.status = to; draw(); emit(); }));
  const areaField = u => {
    if (!canArea) return h('span.sub', {}, `${u.area} ${T.m2}`);
    const inp = h('input.numin.area', { type: 'text', inputmode: 'decimal', value: String(u.area) }); let busy = false;
    const commit = () => { if (busy) return; const v = parseFloat(inp.value.replace(',', '.'));
      if (!isFinite(v) || v <= 0 || v === u.area) { inp.value = String(u.area); return; } busy = true;
      confirmDlg(T.confirmAreaTitle, T.confirmAreaMsg(u.code, u.area, v), () => { u.area = v; busy = false; draw(); emit(); }); 
      const bg = document.querySelector('.sheet-bg.top'); const rev = () => { inp.value = String(u.area); busy = false; }; bg?.addEventListener('click', e => e.target === bg && rev()); bg?.querySelector('.btn:not(.primary)')?.addEventListener('click', rev); };
    inp.addEventListener('keydown', e => e.key === 'Enter' && inp.blur()); inp.addEventListener('change', commit);
    return h('div.areaf', {}, inp, h('small', {}, T.m2));
  };
  function draw() {
    const us = Object.values(data.units).filter(u => u.floor === floor);
    list.replaceChildren(...us.map(u => h('div.urow', {}, h('b.num.cd', {}, u.code), areaField(u),
      h('div.stcell', {}, h('span.status-badge.st-' + u.status, {}, T.fst[u.status]),
        h('button.pill', { disabled: !allowed.length, onclick: () => changeStatus(u) }, T.changeStatusBtn)))));
  }
  const tabs = h('div.chips', {}, data.project.floors.map(f => h('button.pill', { onclick: e => { floor = f.code; [...tabs.children].forEach(b => b.classList.remove('on')); e.currentTarget.classList.add('on'); draw(); } }, T.floorNames[f.code])));
  tabs.children[0].classList.add('on'); draw();
  return allowed.length || canArea ? h('div.ued', {}, tabs, list) : h('div.empty', {}, T.noPerm);
}

/** Account page: user info + logout, then either the employee's unit editor or (for admin) the admin dashboard. */
export function account(content, { onLogout } = {}) {
  const T = t(), user = data.user, allowed = allowedStatuses(user), admin = user.role === 'admin';
  const profile = h('div.panel.acc-side', {}, h('div.avatar', {}, user.name.slice(0, 1)), h('h2', {}, user.name), h('div.sub', {}, T.roleName[user.role] || user.role),
    h('div.rows', {},
      h('div.row', {}, h('span', {}, T.statusPerm), h('b', {}, allowed.length ? allowed.map(s => T.fst[s]).join(' · ') : T.no)),
      h('div.row', {}, h('span', {}, T.areaPerm), h('b', {}, user.perms.editArea ? T.yes : T.no)),
      h('div.row', {}, h('span', {}, T.customPerm), h('b', {}, user.perms.customPlan ? T.yes : T.no)),
      admin ? null : h('div.row', {}, h('span', {}, T.maxDisc), h('b.num', {}, user.perms.maxDiscountPct + '%'))),
    h('button.btn.logout', { onclick: onLogout }, T.logout));
  const main = h('div.panel.acc-main', {}, admin ? adminDashboard() : [h('div.ph', {}, h('h2', {}, T.changeStatus)), unitsEditor(user)]);
  content.append(h('div.screen.account', {}, profile, main)); return { update() {} };
}
