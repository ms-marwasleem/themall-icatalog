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
import { profile } from './profile.js';
import { linksPage } from './links.js';
import { clientsPage } from './clients.js';
import { tasksPage } from './tasks.js';
import { inquiriesPage } from './inquiries.js';
import { inquiryBadge, startInquiries, stopInquiries, onInquiries } from '../../inquiries.js';
import { phasesPage } from './phases.js';
import { reportsPage } from './reports.js';
import { statsPage } from './stats.js';
import { getLang } from '../../i18n.js';
import { icon } from '../icons.js';
import { perm } from '../../core/permissions.js';
import { badgeCount, taskBadge, onTasks, onClients, startPolling, stopPolling } from '../../clients.js';

const PAGES = { overview, employees, units: unitsPage, ppm: ppmPage, locations: locationsPage, plans: plansPage, custom: customPage, project: projectPage, phases: phasesPage, links: linksPage, clients: clientsPage, tasks: tasksPage, inquiries: inquiriesPage, reports: reportsPage, stats: statsPage, profile };
/** Tabs per role. Admin has everything; managers see their team's work; reps see units, requests and their account. */
export const tabsFor = user => {
  if (isAdmin(user)) return ['overview', 'employees', 'units', 'ppm', 'locations', 'phases', 'plans', 'custom', 'project', 'links', 'clients', 'tasks', 'inquiries', 'reports'];
  const p = k => perm(user, k), mgr = user.role === 'manager';
  return [...(p('viewOverview') ? ['overview'] : []), ...(mgr ? ['employees'] : []), 'units', ...(p('managePhases') ? ['phases'] : []), ...(p('editPrice') ? ['ppm'] : []), ...(p('managePlans') ? ['plans'] : []),
    ...(p('sendToClient') || p('viewTeamQuotes') ? ['links'] : []), 'clients', 'tasks', 'inquiries', ...(p('viewReports') ? ['reports'] : [])];
};
let lastTab = (() => { try { return sessionStorage.getItem('isales.dashtab'); } catch (e) { return null; } })();
/** Red badge on a tab = number of empty cells / incomplete rows that tab (or another table that depends on it) still needs. */
const badge = (k, user) => k === 'ppm' ? ppmMissing() : k === 'units' && isAdmin(user) ? unitsIncomplete() : k === 'employees' ? pendingFor(user) : k === 'clients' ? badgeCount(user) : k === 'tasks' ? taskBadge(user) : k === 'inquiries' ? inquiryBadge(user) : 0;
/** The dashboard: one data layer (db.js), pages are plain functions. Returns a node plus destroy(). */
export function dashboard(user, { nav } = {}) {
  const tabs = tabsFor(user); let tab = tabs.includes(lastTab) ? lastTab : tabs[0];
  const bar = h('div.chips.adm-tabs'), body = h('div.adm-body');
  // The tabs are drawn twice from the same list: a vertical menu under the user card (desktop / tablet) and the original strip on top (portrait phone). CSS shows one of them.
  const drawBar = () => { const D = dt(), go = k => () => { tab = lastTab = k; try { sessionStorage.setItem('isales.dashtab', k); } catch (e) {} draw(); window.AppUpdater?.transition(); };
    bar.replaceChildren(...tabs.map(k => { const n = badge(k, user);
      return h('button.pill' + (tab === k ? '.on' : ''), { onclick: go(k) }, D.tabs[k], n ? h('b.dot', {}, String(n)) : null); }));
    nav?.replaceChildren(...tabs.map(k => { const n = badge(k, user);
      return h('button.snav' + (tab === k ? '.on' : ''), { onclick: go(k), 'aria-current': tab === k ? 'page' : null }, h('i', { html: icon(k) }), h('span', {}, D.tabs[k]), n ? h('b.dot', {}, String(n)) : null); })); };
  const draw = () => { drawBar();
    const page = PAGES[tab]({ user, go: k => { tab = lastTab = k; draw(); }, redraw: draw });
    body.replaceChildren(page);
  };
  const off = onChange(() => { if (!document.contains(body)) return off(); if (body.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return; draw(); });
  draw();
  startPolling(); startInquiries(); const offI = onInquiries(() => { if (!document.contains(body)) { offI(); stopInquiries(); return; } drawBar(); });
  const offT = onTasks(() => { if (!document.contains(body)) { offT(); return; } drawBar(); });
  const offC = onClients(() => { if (!document.contains(body)) { offC(); stopPolling(); return; } drawBar(); });
  const demo = isTestSpace() ? h('div.demo-note', {}, h('span', {}, getLang() === 'en' ? 'Test account: everything resets to the original data at the top of every hour.' : 'حساب تجريبي: تُعاد كل البيانات إلى وضعها الأصلي في بداية كل ساعة.'),
    h('a', { href: `https://${location.host.replace(/^isales\./, 'icatalog.')}/`, target: '_blank', rel: 'noopener' }, getLang() === 'en' ? 'Open iCATALOG' : 'افتح iCATALOG')) : null;
  const root = h('div.dash', {}, h('div.ph', {}, h('h2', {}, dt().title)), demo, bar, body);
  root.openProfile = () => { tab = lastTab = 'profile'; draw(); };
  return root;
}
