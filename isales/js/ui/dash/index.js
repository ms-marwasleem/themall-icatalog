import { h } from '../dom.js';
import { db, onChange, isAdmin, isSuper, isTestSpace } from '../../data/db.js';
import { dt } from './dt.js';
import { perfPage, unitsStatsPage, quotesStatsPage, clientsStatsPage } from './statsboard.js';
import { settingsPage } from './settings.js';
import { N } from './strings2.js';
import { setNav, resetTabs } from './dashnav.js';
import { employees } from './employees.js';
import { unitsPage } from './units.js';
import { maintPage, plansPage } from './plans.js';
import { locationsPage } from './locations.js';
import { ppmPage } from './ppm.js';
import { customPage } from './custom.js';
import { projectPage } from './project.js';
import { can } from '../../data/db.js';
import { tabCount, groupCount, tabTitle, TAB_ALERTS } from './alerts.js';
import { profile } from './profile.js';
import { linksPage } from './links.js';
import { clientsPage } from './clients.js';
import { tasksPage } from './tasks.js';
import { inquiriesPage } from './inquiries.js';
import { startInquiries, stopInquiries, onInquiries } from '../../inquiries.js';
import { phasesPage } from './phases.js';
import { reportsPage } from './reports.js';
import { statsPage } from './stats.js';
import { getLang } from '../../i18n.js';
import { icon } from '../icons.js';
import { perm } from '../../core/permissions.js';
import { setBadge } from '../../notify.js';
import { onTasks, onClients, startPolling, stopPolling, markClientsSeen } from '../../clients.js';

const PAGES = { sperf: perfPage, sunits: unitsStatsPage, squotes: quotesStatsPage, sclients: clientsStatsPage, settings: settingsPage, maint: maintPage, employees, units: unitsPage, locs: locationsPage, ppm: ppmPage, plans: plansPage, custom: customPage, project: projectPage, phases: phasesPage, links: linksPage, clients: clientsPage, tasks: tasksPage, inquiries: inquiriesPage, reports: reportsPage, stats: statsPage, profile };
/** Pages a user may open (flat list, from the permissions). The dashboard groups them into sections below. */
const flatTabs = user => {
  if (isAdmin(user)) return ['sperf', 'sunits', 'squotes', 'sclients', 'employees', 'units', 'locs', 'ppm', 'phases', 'plans', 'maint', 'custom', 'project', 'links', 'clients', 'tasks', 'inquiries', 'reports', 'settings'];
  const p = k => perm(user, k), mgr = user.role === 'manager';
  return ['sperf', ...(perm(user, 'viewOverview') ? ['sunits'] : []), 'squotes', 'sclients', ...(mgr ? ['employees'] : []), 'units', ...(p('managePhases') ? ['phases'] : []), ...(p('editPrice') ? ['ppm'] : []), ...(p('managePlans') ? ['plans'] : []),
    ...(p('sendToClient') || p('viewTeamQuotes') ? ['links'] : []), 'clients', 'tasks', ...(p('viewCatalog') ? ['inquiries'] : []), ...(p('viewReports') ? ['reports'] : [])];
};
/** Four sections, each with at most five inner tabs. A section or tab the user may not use is hidden. «pricing» = payment plans + price per m² + custom plan on one page. */
export const GROUPS = [
  { id: 'overview', tabs: ['sperf', 'sunits', 'squotes', 'sclients'] },
  { id: 'crm', tabs: ['clients', 'tasks', 'links', 'inquiries'] },
  { id: 'project', tabs: ['project', 'units', 'locs', 'phases'] },
  { id: 'pricing', tabs: ['plans', 'maint', 'ppm', 'custom'] },
  { id: 'team', tabs: ['employees', 'reports', 'settings'] }
];
export const tabsFor = user => flatTabs(user);
export const groupsFor = user => { const t = tabsFor(user); return GROUPS.map(g => ({ id: g.id, tabs: g.tabs.filter(k => t.includes(k)) })).filter(g => g.tabs.length); };
const secOf = (user, tab) => groupsFor(user).find(g => g.tabs.includes(tab))?.id || null;
let lastTab = (() => { try { return sessionStorage.getItem('isales.dashtab'); } catch (e) { return null; } })();
/** Red badge on a tab / section = sum of the alerts living in it (one source: alerts.js). The same alerts also carry their own badge on the exact element inside the page. */
const badge = (k, user) => tabCount(k, user);
const keysOf = g => g.tabs.flatMap(k => TAB_ALERTS[k] || []);
/** Bring the active chip into view by scrolling ONLY its own row (scrollIntoView also scrolls the page itself sideways on iPad and leaves a white strip at the screen edge). */
const reveal = r => { const on = r.querySelector('.on'); if (!on || r.scrollWidth <= r.clientWidth) return; const a = on.getBoundingClientRect(), b = r.getBoundingClientRect(); if (a.left < b.left) r.scrollLeft -= b.left - a.left; else if (a.right > b.right) r.scrollLeft += a.right - b.right; };
/** The dashboard: one data layer (db.js), pages are plain functions. Returns a node plus destroy(). */
export function dashboard(user, { nav } = {}) {
  const groups = groupsFor(user), tabs = groups.flatMap(g => g.tabs); let tab = tabs.includes(lastTab) || lastTab === 'profile' ? lastTab : tabs[0];
  { let w = null; try { w = sessionStorage.getItem('isales.wanttab'); sessionStorage.removeItem('isales.wanttab'); } catch (e) {} if (w && tabs.includes(w)) tab = lastTab = w; } // opened from a notification
  const secName = h('span.ph-sec'), bar = h('div.chips.adm-tabs'), inner = h('div.chips.inner-tabs'), body = h('div.adm-body'), N_ = () => N().sec;
  const sumBadge = g => groupCount(g, user);
  // Sections are drawn twice from the same list: a vertical menu under the user card (desktop / tablet) and a strip on top (portrait phone). Inner tabs sit above the page.
  const open = k => { resetTabs(); if (k === 'clients') markClientsSeen(user); tab = lastTab = k; try { sessionStorage.setItem('isales.dashtab', k); } catch (e) {} draw(); body.scrollTop = 0; window.AppUpdater?.transition(); };
  const drawBar = () => { const D = dt(), cur = secOf(user, tab), g0 = groups.find(g => g.id === cur);
    setBadge(groups.reduce((n, g) => n + sumBadge(g), 0)); // the same total as a red number on the app icon
    secName.textContent = g0 ? ' · ' + N_()[g0.id] : '';
    const goSec = g => () => open(g.tabs.includes(tab) ? tab : g.tabs[0]);
    bar.replaceChildren(...groups.map(g => { const n = sumBadge(g); return h('button.pill' + (cur === g.id ? '.on' : ''), { onclick: goSec(g), title: tabTitle(keysOf(g), user) || null }, N_()[g.id], n ? h('b.dot', {}, String(n)) : null); }));
    nav?.replaceChildren(...groups.map(g => { const n = sumBadge(g);
      return h('button.snav' + (cur === g.id ? '.on' : ''), { onclick: goSec(g), title: tabTitle(keysOf(g), user) || null, 'aria-current': cur === g.id ? 'page' : null }, h('i', { html: icon(g.id === 'overview' ? 'overview' : g.id === 'crm' ? 'clients' : g.id === 'project' ? 'project' : g.id === 'pricing' ? 'ppm' : 'employees') }), h('span', {}, N_()[g.id]), n ? h('b.dot', {}, String(n)) : null); }));
    const label = k => D.tabs[k] || N().tab[k] || k;
    inner.replaceChildren(...(g0 && g0.tabs.length > 1 ? g0.tabs.map(k => { const n = badge(k, user); return h('button.pill.sm' + (tab === k ? '.on' : ''), { onclick: () => open(k), title: tabTitle(TAB_ALERTS[k] || [], user) || null }, label(k), n ? h('b.dot', {}, String(n)) : null); }) : []));
    inner.hidden = !inner.childNodes.length;
    requestAnimationFrame(() => [bar, inner].forEach(reveal)); };
  const draw = () => { drawBar();
    const page = PAGES[tab]({ user, go: k => open(k), redraw: draw });
    body.replaceChildren(page);
  };
  const can = k => tabs.includes(k);
  if (tab === 'clients') markClientsSeen(user);
  setNav(k => open(k), k => can(k));
  const onGo = ev => { if (!document.contains(body)) return document.removeEventListener('isales:gotab', onGo); if (tabs.includes(ev.detail)) { try { sessionStorage.removeItem('isales.wanttab'); } catch (e) {} open(ev.detail); } };
  document.addEventListener('isales:gotab', onGo);
  const off = onChange(() => { if (!document.contains(body)) return off(); if (body.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return; draw(); });
  draw();
  startPolling(); startInquiries(user); const offI = onInquiries(() => { if (!document.contains(body)) { offI(); stopInquiries(); return; } drawBar(); });
  const offT = onTasks(() => { if (!document.contains(body)) { offT(); return; } drawBar(); });
  const offC = onClients(() => { if (!document.contains(body)) { offC(); stopPolling(); return; } if (tab === 'clients') markClientsSeen(user); drawBar(); });
  const demo = isTestSpace() ? h('div.demo-note', {}, h('span', {}, getLang() === 'en' ? 'Test account: everything resets to the original data at the top of every hour.' : 'حساب تجريبي: تُعاد كل البيانات إلى وضعها الأصلي في بداية كل ساعة.'),
    h('a', { href: `https://${location.host.replace(/^isales\./, 'icatalog.')}/`, target: '_blank', rel: 'noopener' }, getLang() === 'en' ? 'Open iCATALOG' : 'افتح iCATALOG')) : null;
  const root = h('div.dash', {}, h('div.ph', {}, h('h2', {}, dt().title, secName)), demo, bar, h('div.tpanel', {}, inner, body));
  root.openProfile = () => { resetTabs(); tab = lastTab = 'profile'; draw(); body.scrollTop = 0; };
  return root;
}
