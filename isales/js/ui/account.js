import { h } from './dom.js';
import { t } from '../i18n.js';
import { data } from '../store.js';
import { dt, jobName } from './dash/dt.js';
import { db } from '../data/db.js';
import { installEntry, installButton } from './install.js';
import { themeButton } from './themePicker.js';
import { icon } from './icons.js';
import { getLang } from '../i18n.js';
import { dashboard } from './dash/index.js';

/** Account page: user info + logout (left), and the dashboard for the user's role (right). Admin has no "available permissions" list: admin has everything. */
export function account(content, { onLogout } = {}) {
  const T = t(), D = dt(), user = data.user, admin = user.role === 'admin', p = user.perms;
  const row = (l, v) => h('div.row', {}, h('span', {}, l), h('b', {}, v));
  const nav = h('nav.side-nav', { 'aria-label': D.title });
  const profile = h('div.panel.acc-side', {}, h('div.acc-id', {}, h('div.avatar', {}, user.name.slice(0, 1)), h('h2', {}, user.name), h('div.sub', {}, user.superAdmin ? T.roleName.sys : jobName(user, db.titles)), h('div.sub.em', {}, user.email || D.emp.noEmail),
      h('button.acc-tog', { 'aria-label': T.accMore, 'aria-expanded': 'false', onclick: e => { const o = profile.classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', String(o)); } }, h('i.chev'))),
    admin ? null : h('div.rows', {},
      row(T.statusPerm, p.statuses.length ? p.statuses.map(s => T.fst[s]).join(' · ') : T.no), row(T.areaPerm, p.editArea ? T.yes : T.no), row(T.customPerm, p.customPlan ? T.yes : T.no), row(T.maxDisc, p.maxDiscountPct + '%')),
    nav,
    h('div.acc-tools', {}, installButton(), themeButton(), h('button.tbtn.sm', { title: T.newClient, onclick: () => document.dispatchEvent(new CustomEvent('isales:tool', { detail: 'reset' })), html: icon('refresh') }),
      h('button.tbtn.sm.lang', { onclick: () => document.dispatchEvent(new CustomEvent('isales:tool', { detail: 'lang' })) }, getLang() === 'ar' ? 'EN' : 'ع')),
    h('button.btn.myacc', { onclick: () => main.firstChild.openProfile() }, T.account),
    h('button.btn.logout', { onclick: onLogout }, T.logout), installEntry());
  const onProfile = () => { if (!profile.isConnected) return window.removeEventListener('isales:profile', onProfile); profile.querySelector('.avatar').textContent = user.name.slice(0, 1); profile.querySelector('h2').textContent = user.name; };
  window.addEventListener('isales:profile', onProfile);
  const main = h('div.panel.acc-main', {}, dashboard(user, { nav }));
  content.append(h('div.screen.account', {}, profile, main)); return { update() {} };
}
