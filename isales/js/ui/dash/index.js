import { h } from '../dom.js';
import { db, onChange, isAdmin, isSuper, isTestSpace } from '../../data/db.js';
import { dt } from './dt.js';
import { perfPage, unitsStatsPage, quotesStatsPage, clientsStatsPage } from './statsboard.js';
import { convPage } from './conv.js';
import { settingsPage } from './settings.js';
import { globalSearch } from './gsearch.js';
import { N } from './strings2.js';
import { setNav } from './dashnav.js';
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

const PAGES = { sperf: perfPage, sunits: unitsStatsPage, squotes: quotesStatsPage, sclients: clientsStatsPage, conv: convPage, settings: settingsPage, pricing: pricingPage, employees, units: unitsPage, ppm: ppmPage, locations: locationsPage, plans: plansPage, custom: customPage, project: projectPage, phases: phasesPage, links: linksPage, clients: clientsPage, tasks: tasksPage, inquiries: inquiriesPage, reports: reportsPage, stats: statsPage, profile };
/** Pages a user may open (flat list, from the permissions). The dashboard groups them into sections below. */
const flatTabs = user => {
  if (isAdmin(user)) return ['sperf', 'sunits', 'squotes', 'sclients', 'employees', 'units', 'ppm', 'phases', 'plans', 'custom', 'locations', 'project', 'links', 'clients', 'tasks', 'inquiries', 'reports', 'settings'];
  const p = k => perm(user, k), mgr = user.role === 'manager';
  return ['sperf', ...(perm(user, 'viewOverview') ? ['sunits'] : []), 'squotes', 'sclients', ...(mgr ? ['employees'] : []), 'units', ...(p('managePhases') ? ['phases'] : []), ...(p('editPrice') ? ['ppm'] : []), ...(p('managePlans') ? ['plans'] : []),
    ...(p('sendToClient') || p('viewTeamQuotes') ? ['links'] : []), 'clients', 'tasks', 'inquiries', ...(p('viewReports') ? ['reports'] : [])];
};
/** Four sections, each with at most five inner tabs. A section or tab the user may not use is hidden. «pricing» = payment plans + price per m² + custom plan on one page. */
export const GROUPS = [
  { id: 'overview', tabs: ['sperf', 'sunits', 'squotes', 'sclients'] },
  { id: 'crm', tabs: ['clients', 'tasks', 'links', 'inquiries', 'conv'] },
  { id: 'project', tabs: ['units', 'phases', 'pricing', 'locations', 'project'] },
  { id: 'team', tabs: ['employees', 'reports', 'settings'] }
];
const PRICING = ['plans', 'ppm', 'custom'];
export const tabsFor = user => { const f = flatTabs(user), out = [];
  for (const k of f) { if (PRICING.includes(k)) { if (!out.includes('pricing')) out.push('pricing'); } else out.push(k); }
  if (f.includes('clients')) out.push('conv'); return out; };
export const groupsFor = user => { const t = tabsFor(user); return GROUPS.map(g => ({ id: g.id, tabs: g.tabs.filter(k => t.includes(k)) })).filter(g => g.tabs.length); };
const secOf = (user, tab) => groupsFor(user).find(g => g.tabs.includes(tab))?.id || null;
/** Payment plans, price per m² and the custom plan: one page, one card per part the user may use. */
function pricingPage(ctx) {
  const { user } = ctx, D = dt(), P = N().pricing, f = flatTabs(user), part = (k, fn, label) => f.includes(k) ? h('section.prsec', {}, h('h3.sech', {}, label), fn(ctx)) : null;
  return h('div.prpage', {}, part('plans', plansPage, P.plans), part('ppm', ppmPage, P.ppm), part('custom', customPage, P.custom));
}
let lastTab = (() => { try { return sessionStorage.getItem('isales.dashtab'); } catch (e) { return null; } })();
/** Red badge on a tab = number of empty cells / incomplete rows that tab (or another table that depends on it) still needs. */
const badge = (k, user) => k === 'ppm' || k === 'pricing' ? ppmMissing() : k === 'units' && isAdmin(user) ? unitsIncomplete() : k === 'employees' ? pendingFor(user) : k === 'clients' ? badgeCount(user) : k === 'tasks' ? taskBadge(user) : k === 'inquiries' ? inquiryBadge(user) : 0;
/** The dashboard: one data layer (db.js), pages are plain functions. Returns a node plus destroy(). */
export function dashboard(user, { nav } = {}) {
  const groups = groupsFor(user), tabs = groups.flatMap(g => g.tabs); let tab = tabs.includes(lastTab) || lastTab === 'profile' ? lastTab : tabs[0];
  const bar = h('div.chips.adm-tabs'), inner = h('div.chips.inner-tabs'), body = h('div.adm-body'), N_ = () => N().sec;
  const sumBadge = g => g.tabs.reduce((a, k) => a + badge(k, user), 0);
  // Sections are drawn twice from the same list: a vertical menu under the user card (desktop / tablet) and a strip on top (portrait phone). Inner tabs sit above the page.
  const open = k => { tab = lastTab = k; try { sessionStorage.setItem('isales.dashtab', k); } catch (e) {} draw(); window.AppUpdater?.transition(); };
  const drawBar = () => { const D = dt(), cur = secOf(user, tab), g0 = groups.find(g => g.id === cur);
    const goSec = g => () => open(g.tabs.includes(tab) ? tab : g.tabs[0]);
    bar.replaceChildren(...groups.map(g => { const n = sumBadge(g); return h('button.pill' + (cur === g.id ? '.on' : ''), { onclick: goSec(g) }, N_()[g.id], n ? h('b.dot', {}, String(n)) : null); }));
    nav?.replaceChildren(...groups.map(g => { const n = sumBadge(g);
      return h('button.snav' + (cur === g.id ? '.on' : ''), { onclick: goSec(g), 'aria-current': cur === g.id ? 'page' : null }, h('i', { html: icon(g.id === 'overview' ? 'overview' : g.id === 'crm' ? 'clients' : g.id === 'project' ? 'project' : 'employees') }), h('span', {}, N_()[g.id]), n ? h('b.dot', {}, String(n)) : null); }));
    const label = k => D.tabs[k] || N().tab[k] || k;
    inner.replaceChildren(...(g0 && g0.tabs.length > 1 ? g0.tabs.map(k => { const n = badge(k, user); return h('button.pill.sm' + (tab === k ? '.on' : ''), { onclick: () => open(k) }, label(k), n ? h('b.dot', {}, String(n)) : null); }) : []));
    inner.hidden = !inner.childNodes.length;
    requestAnimationFrame(() => [bar, inner].forEach(r => r.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }))); };
  const draw = () => { drawBar();
    const page = PAGES[tab]({ user, go: k => { tab = lastTab = k; draw(); }, redraw: draw });
    body.replaceChildren(page);
  };
  const can = k => tabs.includes(k);
  const real = k => PRICING.includes(k) ? 'pricing' : k;
  setNav(k => open(real(k)), k => can(real(k)));
  const off = onChange(() => { if (!document.contains(body)) return off(); if (body.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return; draw(); });
  draw();
  startPolling(); startInquiries(); const offI = onInquiries(() => { if (!document.contains(body)) { offI(); stopInquiries(); return; } drawBar(); });
  const offT = onTasks(() => { if (!document.contains(body)) { offT(); return; } drawBar(); });
  const offC = onClients(() => { if (!document.contains(body)) { offC(); stopPolling(); return; } drawBar(); });
  const demo = isTestSpace() ? h('div.demo-note', {}, h('span', {}, getLang() === 'en' ? 'Test account: everything resets to the original data at the top of every hour.' : 'حساب تجريبي: تُعاد كل البيانات إلى وضعها الأصلي في بداية كل ساعة.'),
    h('a', { href: `https://${location.host.replace(/^isales\./, 'icatalog.')}/`, target: '_blank', rel: 'noopener' }, getLang() === 'en' ? 'Open iCATALOG' : 'افتح iCATALOG')) : null;
  const root = h('div.dash', {}, h('div.ph', {}, h('h2', {}, dt().title), globalSearch({ user, go: k => { tab = lastTab = k; draw(); }, can })), demo, bar, h('div.tpanel', {}, inner, body));
  root.openProfile = () => { tab = lastTab = 'profile'; draw(); };
  return root;
}
