import { h } from '../dom.js';
import { isAdmin, ppmMissing, unitsIncomplete } from '../../data/db.js';
import { pendingFor } from './approvals.js';
import { store, movedToMe, overdueFor, dueTasks } from '../../clients.js';
import { inquiryBadge } from '../../inquiries.js';
import { getLang } from '../../i18n.js';

/** The ONE source of every alert on the dashboard. Each alert has a key; the badge on a tab, on its section and on the exact place inside the page (alertDot) all read these counts, so they can never disagree and they vanish together when the alert is solved. */
export const alertCounts = user => ({
  moved: movedToMe(user).length,
  newClients: store.list.filter(c => c.uid === 'catalog').length,
  overdue: overdueFor(user).length,
  tasksLate: dueTasks(user).filter(t => t.due < startOfToday()).length,
  tasksToday: dueTasks(user).filter(t => t.due >= startOfToday()).length,
  inquiries: inquiryBadge(user),
  approvals: pendingFor(user),
  ppm: ppmMissing(),
  units: isAdmin(user) ? unitsIncomplete() : 0
});
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
/** Which alerts live on which inner tab. */
export const TAB_ALERTS = { clients: ['newClients', 'moved', 'overdue'], tasks: ['tasksLate', 'tasksToday'], inquiries: ['inquiries'], employees: ['approvals'], ppm: ['ppm'], units: ['units'] };
export const tabCount = (k, user, c = alertCounts(user)) => (TAB_ALERTS[k] || []).reduce((a, key) => a + c[key], 0);
export const groupCount = (g, user) => { const c = alertCounts(user); return g.tabs.reduce((a, k) => a + tabCount(k, user, c), 0); };
/** The red number placed on the exact element the alert is about (null when nothing is pending). */
export const alertDot = (key, user) => { const n = alertCounts(user)[key]; return n ? h('b.dot', { 'aria-label': String(n) }, String(n)) : null; };
/** Plain-language names of the alerts (used by the tab tooltips). */
export const ALERT_NAME = { ar: { newClients: 'عملاء جدد من الكتالوج', moved: 'عملاء نُقلوا إليك', overdue: 'متابعات متأخرة', tasksLate: 'مهام متأخرة', tasksToday: 'مهام اليوم', inquiries: 'طلبات كتالوج جديدة', approvals: 'موافقات معلّقة', ppm: 'خلايا سعر المتر الناقصة', units: 'وحدات ناقصة البيانات' },
  en: { newClients: 'New clients from the catalog', moved: 'Clients transferred to you', overdue: 'Overdue follow-ups', tasksLate: 'Overdue tasks', tasksToday: "Today's tasks", inquiries: 'New catalog requests', approvals: 'Pending approvals', ppm: 'Missing price-per-m² cells', units: 'Units with missing data' } };
export const alertName = key => ALERT_NAME[getLang() === 'en' ? 'en' : 'ar'][key];
/** Tooltip for a tab/section badge: lists what the number is made of. */
export const tabTitle = (keys, user) => { const c = alertCounts(user); return keys.filter(k => c[k]).map(k => `${alertName(k)}: ${c[k]}`).join(' · '); };
