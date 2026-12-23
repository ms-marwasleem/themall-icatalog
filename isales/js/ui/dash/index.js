import { h } from '../dom.js';
import { db, onChange, isAdmin, isSuper, isTestSpace } from '../../data/db.js';
import { dt } from './dt.js';
import { overview } from './overview.js';
import { employees } from './employees.js';
import { unitsPage } from './units.js';
import { plansPage } from './plans.js';
import { ppmPage } from './ppm.js';
import { locationsPage } from './locations.js';
import { customPage } from './custom.js';
import { projectPage } from './project.js';
import { ppmMissing, unitsIncomplete, can } from '../../data/db.js';
import { pendingFor } from './approvals.js';
import { auditPage } from './audit.js';
import { profile } from './profile.js';
import { linksPage } from './links.js';
import { floorsPage } from './floors.js';
import { clientsPage } from './clients.js';
import { statsPage } from './stats.js';
import { getLang } from '../../i18n.js';
import { badgeCount, onClients, startPolling, stopPolling } from '../../clients.js';

const PAGES = { overview, employees, units: unitsPage, ppm: ppmPage, locations: locationsPage, plans: plansPage, custom: customPage, project: projectPage, audit: auditPage, links: linksPage, floors: floorsPage, clients: clientsPage, stats: statsPage, profile };
/** Tabs per role. Admin has everything; managers see their team's work; reps see units, requests and their account. */
export const tabsFor = user => {
  if (isAdmin(user)) return ['overview', 'employees', 'units', 'floors', 'ppm', 'locations', 'plans', 'custom', 'project', 'links', 'clients', 'audit', ...(isSuper(user) ? ['stats'] : []), 'profile'];
  if (user.role === 'manager') return ['overview', 'units', ...(user.perms.editPrice ? ['ppm'] : []), ...(user.perms.managePlans ? ['plans'] : []), 'links', 'clients', 'audit', 'profile'];
  return ['units', ...(user.perms.editPrice ? ['ppm'] : []), ...(user.perms.managePlans ? ['plans'] : []), 'links', 'clients', 'profile'];
};
let lastTab = null;
/** Red badge on a tab = number of empty cells / incomplete rows that tab (or another table that depends on it) still needs. */
const badge = (k, user) => k === 'ppm' ? ppmMissing() : k === 'units' && isAdmin(user) ? unitsIncomplete() : k === 'audit' ? pendingFor(user) : k === 'clients' ? badgeCount(user) : 0;
/** The dashboard: one data layer (db.js), pages are plain functions. Returns a node plus destroy(). */
export function dashboard(user) {
  const tabs = tabsFor(user); let tab = tabs.includes(lastTab) ? lastTab : tabs[0];
  const bar = h('div.chips.adm-tabs'), body = h('div.adm-body');
  const drawBar = () => { const D = dt();
    bar.replaceChildren(...tabs.map(k => { const n = badge(k, user);
      return h('button.pill' + (tab === k ? '.on' : ''), { onclick: () => { tab = lastTab = k; draw(); } }, D.tabs[k], n ? h('b.dot', {}, String(n)) : null); })); };
  const draw = () => { drawBar();
    const page = PAGES[tab]({ user, go: k => { tab = lastTab = k; draw(); }, redraw: draw });
    body.replaceChildren(page);
  };
  const off = onChange(() => { if (!document.contains(body)) return off(); if (body.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return; draw(); });
  draw();
  startPolling(); const offC = onClients(() => { if (!document.contains(body)) { offC(); stopPolling(); return; } drawBar(); });
  const demo = isTestSpace() ? h('div.demo-note', {}, h('span', {}, getLang() === 'en' ? 'Test account: everything resets to the original data at the top of every hour.' : 'حساب تجريبي: تُعاد كل البيانات إلى وضعها الأصلي في بداية كل ساعة.'),
    h('a', { href: `https://${location.host.replace(/^isales\./, 'icatalog.')}/?demo=1`, target: '_blank', rel: 'noopener' }, getLang() === 'en' ? 'Open the test iCATALOG' : 'افتح iCATALOG التجريبي')) : null;
  return h('div.dash', {}, h('div.ph', {}, h('h2', {}, dt().title)), demo, bar, body);
}
