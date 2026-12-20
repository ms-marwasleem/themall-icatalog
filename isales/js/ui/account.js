import { h } from './dom.js';
import { t } from '../i18n.js';
import { state, data, set, emit } from '../store.js';
import { allowedStatuses } from '../core/permissions.js';

/** Employee account page: everything the employee may change lives here, never inside the presentation screens. */
export function account(content) {
  const T = t(), user = data.user, allowed = allowedStatuses(user); let floor = data.project.floors[0].code;
  const list = h('div.ulist');
  const profile = h('div.panel.acc-side', {}, h('div.avatar', {}, user.name.slice(0, 1)), h('h2', {}, user.name), h('div.sub', {}, T.roleName[user.role] || user.role),
    h('div.rows', {},
      h('div.row', {}, h('span', {}, T.statusPerm), h('b', {}, allowed.length ? allowed.map(s => T.fst[s]).join(' · ') : T.no)),
      h('div.row', {}, h('span', {}, T.customPerm), h('b', {}, user.perms.customPlan ? T.yes : T.no)),
      h('div.row', {}, h('span', {}, T.maxDisc), h('b.num', {}, user.perms.maxDiscountPct + '%'))));
  function draw() {
    const us = Object.values(data.units).filter(u => u.floor === floor);
    list.replaceChildren(...us.map(u => h('div.urow', {}, h('b.num.cd', {}, u.code), h('span.sub', {}, `${u.area} ${T.m2}`),
      h('div.chips', {}, ['available', 'reserved', 'sold'].map(s => h('button.pill.st-' + s + (u.status === s ? '.on' : ''), { disabled: !allowed.includes(s), onclick: () => { u.status = s; draw(); emit(); } }, T.fst[s]))))));
  }
  const tabs = h('div.chips', {}, data.project.floors.map(f => h('button.pill', { onclick: e => { floor = f.code; [...tabs.children].forEach(b => b.classList.remove('on')); e.currentTarget.classList.add('on'); draw(); } }, T.floorNames[f.code])));
  tabs.children[0].classList.add('on');
  const main = h('div.panel.acc-main', {}, h('div.ph', {}, h('h2', {}, T.changeStatus)), h('div.hint.plain', {}, T.changeHint),
    allowed.length ? [tabs, list] : h('div.empty', {}, T.noPerm));
  draw();
  content.append(h('div.screen.account', {}, profile, main)); return { update() {} };
}
