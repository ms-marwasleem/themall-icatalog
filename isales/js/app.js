import './track.js';
import { setBadge } from './notify.js';
import './ui/viewportGuard.js';
import { h } from './ui/dom.js';
import { toast, notice } from './ui/dialog.js';
import { icon } from './ui/icons.js';
import { t, getLang, setLang, setCurrency, setFloors } from './i18n.js';
import { state, set, subscribe, data, resetSession, logout } from './store.js';
import { loginScreen } from './ui/auth.js';
import * as S from './ui/screens.js';
import { installButton } from './ui/install.js';
import { themeButton } from './ui/themePicker.js';
import './theme.js';
import { shortlistPanel } from './ui/panels.js';

// A notification was tapped: open the dashboard on the page it is about (the dashboard reads isales.wanttab when it is created, or gets the event when it is already open).
{ const q = new URLSearchParams(location.search).get('gotab'); if (q) { try { sessionStorage.setItem('isales.wanttab', q); } catch (e) {} history.replaceState(null, '', location.pathname); } }
const wantTab = tab => { try { sessionStorage.setItem('isales.wanttab', tab); } catch (e) {} document.dispatchEvent(new CustomEvent('isales:gotab', { detail: tab })); if (data.user && state.route !== 'account') set({ route: 'account', showShortlist: false }); };
navigator.serviceWorker?.addEventListener('message', ev => { if (ev.data?.type === 'isales:gotab') wantTab(ev.data.tab); });
const NAV = [['home', 'home'], ['gallery', 'image'], ['location', 'pin'], ['floors', 'layers'], ['calc', 'calc']];
const root = document.getElementById('app');
let current = null, mounted = null, mountedLang = null;

function shell() {
  const T = t();
  const badge = h('span.badge', {}, String(state.shortlist.length));
  badge.hidden = !state.shortlist.length;
  const top = h('div.topbar', {}, h('div.brand', {}, h('div.proj', {}, data.project.name)),
    h('div.tools', {}, h('button.tbtn.star' + (state.shortlist.length ? '.has' : ''), { onclick: openShortlist, html: icon('star') }, badge), state.route === 'account' ? h('button.tbtn.back', { title: T.toolBack, 'aria-label': T.toolBack, onclick: () => go(prevRoute), html: icon('back') }) : h('button.tbtn', { onclick: () => go('account'), html: icon('user') })));
  const content = h('div.content');
  const nav = h('nav.nav', {}, NAV.map(([k, ic]) => h('button' + (state.route === k ? '.active' : ''), { onclick: () => go(k), html: icon(ic) + `<span>${T[k]}</span>` })));
  const foot = h('div.bottom', {}, h('a.logo-s', { href: '#', title: 'iSALES', html: '<i>i</i>SALES' }), nav,
    h('div.btools', {}, installButton(), themeButton(), h('button.tbtn.sm', { title: T.newClient, onclick: askReset, html: icon('refresh') }),
      h('button.tbtn.sm.lang', { onclick: toggleLang }, getLang() === 'ar' ? 'EN' : 'ع')));
  root.replaceChildren(h('div.app' + (state.route === 'account' ? '.is-acc' : ''), {}, top, content, foot));
  return content;
}
function toggleLang() { setLang(getLang() === 'ar' ? 'en' : 'ar'); mounted = null; render(); }
// the dashboard card on phones carries the same tool buttons (the bottom tool row is hidden there)
document.addEventListener('isales:tool', ev => { if (ev.detail === 'lang') toggleLang(); else if (ev.detail === 'reset') askReset(); });
function askReset() {
  const T = t(), close = () => bg.remove();
  const bg = h('div.sheet-bg', { onclick: e => e.target === bg && close() }, h('div.dlg', {}, h('h3', {}, T.resetTitle), h('p', {}, T.resetMsg),
    h('div.btn-row', {}, h('button.btn', { onclick: close }, T.cancel), h('button.btn.primary', { onclick: () => { close(); resetSession(); mounted = null; render(); } }, T.resetOk))));
  document.body.append(bg);
}
let prevRoute = 'home';
function go(route) { if (state.route !== 'account') prevRoute = state.route; slClose?.(); set({ route, showShortlist: false, selected: route === state.route ? state.selected : null, panel: 'floor' }); }
let slClose = null;
document.addEventListener('isales:editcustom', ev => { const u = data.units[ev.detail]; if (!u) return; slClose?.(); set({ route: 'floors', floor: u.floor, selected: ev.detail, panel: 'price', cpOpen: true, cpScroll: true, showShortlist: false, fstatus: null, fact: null }); });
/** Portrait phone: the shortlist opens as a full-page popup (X or tap outside closes it). */
function shortlistPopup() {
  if (slClose) return slClose();
  const body = h('div.slpop-body'), draw = () => body.replaceChildren(shortlistPanel());
  const close = () => { off(); bg.remove(); slClose = null; };
  const bg = h('div.slpop', { onclick: e => e.target === bg && close() }, h('div.slpop-box', {}, h('button.slpop-x', { onclick: close, 'aria-label': 'close', html: '✕' }), body));
  const off = subscribe(() => { if (!document.querySelector('.sheet-bg')) draw(); });
  slClose = close; draw(); document.body.append(bg);
}
function openShortlist() { if (matchMedia('(orientation:portrait)').matches) return shortlistPopup(); if (!['floors'].includes(state.route)) set({ route: 'floors', showShortlist: true }); else set({ showShortlist: !state.showShortlist }); }
function render() {
  if (data.user && sessionStorage.getItem('isales.wanttab') && state.route !== 'account') { set({ route: 'account', showShortlist: false }); return; }
  if (!data.user) { if (mounted !== 'login') { mounted = 'login'; current?.destroy?.(); current = null; loginScreen(root, () => { mounted = null; set({ route: 'home' }); }); } return; }
  const key = state.route + getLang();
  if (key !== mounted) {
    mounted = key; current?.destroy?.();
    const content = shell(); current = S[state.route](content, { onLogout: () => { logout(); mounted = null; render(); } });
    return;
  }
  const b = root.querySelector('.tbtn.star .badge'); if (b) { b.textContent = state.shortlist.length; b.hidden = !state.shortlist.length; b.parentElement.classList.toggle('has', !!state.shortlist.length); }
  current.update?.();
}
/** iOS home-screen apps: the web view can end above the screen's bottom edge (or report a safe area that is already excluded).
 *  Measure the real height; if there is a gap, don't add the bottom safe-area padding on top of it. */
function measureViewport() {
  const probe = h('div', { style: { position: 'fixed', left: '0', top: '0', width: '1px', height: '100%', pointerEvents: 'none', visibility: 'hidden' } });
  document.body.append(probe); const inner = probe.offsetHeight; probe.remove();
  const portrait = matchMedia('(orientation:portrait)').matches, full = portrait ? Math.max(screen.height, screen.width) : Math.min(screen.height, screen.width);
  const gap = (navigator.standalone || matchMedia('(display-mode:standalone)').matches) ? full - inner : 0;
  document.documentElement.style.setProperty('--sab', gap > 8 ? '8px' : 'max(8px, env(safe-area-inset-bottom))');
}
measureViewport(); addEventListener('resize', measureViewport); addEventListener('orientationchange', () => setTimeout(measureViewport, 300));
setLang(getLang()); setCurrency(data.project.currency); setFloors(data.project.floors);
subscribe(render);
/* Auto-update (see /updater.js): before the page reloads for a new version the working state is kept, then restored, so nothing the employee was doing is lost. */
{ const KEY = 'isales.resume', UP = () => window.AppUpdater;
  const keep = ['route', 'floor', 'selected', 'panel', 'planId', 'downPct', 'freq', 'cp', 'shortlist', 'picks', 'cpOpen', 'zoomFloor', 'fstatus', 'fact'];
  if (UP()) UP().hooks.save = () => { const o = {}; keep.forEach(k => o[k] = state[k]); o.filters = { ...state.filters, acts: [...state.filters.acts] }; o.user = data.user?.id; sessionStorage.setItem(KEY, JSON.stringify(o)); };
  try { const raw = sessionStorage.getItem(KEY); if (raw) { sessionStorage.removeItem(KEY); const o = JSON.parse(raw);
    if (data.user && o.user === data.user.id) { const f = o.filters || {}; delete o.user; delete o.filters; Object.assign(state, o, { filters: { ...state.filters, ...f, acts: new Set(f.acts || []) } }); } } } catch (e) {}
  let lastRoute = state.route; subscribe(() => { if (state.route !== lastRoute) { lastRoute = state.route; UP()?.transition(); } }); }
import { detectServer, onSyncStatus, syncState } from './sync.js';
window.addEventListener('isales:syncerror', ev => toast(`⚠️ لم يُحفظ التعديل على الخادم (${ev.detail.status || ''} ${ev.detail.err || ''})`, true));
window.addEventListener('isales:conflict', ev => notice('تنبيه: تعارض في التعديل', `الوحدة ${ev.detail.codes.join('، ')} تغيّرت من موظف آخر أثناء عملك دون اتصال. لم يُطبَّق تعديلك، وأُرسل إلى المسؤول الأعلى للمراجعة في لوحة التحكم.`));
/* small pill: offline / changes waiting to be sent (only when a server is behind the app) */
{ const pill = h('div.sync-pill', { style: 'display:none' }); document.body.append(pill);
  const upd = s => { const wait = s.server && s.pending, off = s.server && !s.online; pill.style.display = wait || off ? 'block' : 'none'; pill.textContent = wait ? (off ? 'دون اتصال: تعديلاتك محفوظة وستُرسل عند عودة الاتصال' : 'جارٍ إرسال التعديلات…') : 'دون اتصال: تُعرض آخر بيانات محدّثة'; };
  /* portrait: sit in the free space of the bottom row (between the iSALES logo and the tool buttons) so it never covers the nav buttons */
  const place = () => { const logo = document.querySelector('.logo-s'), tools = document.querySelector('.btools');
    if (!matchMedia('(orientation:portrait)').matches || !logo || !tools) { pill.classList.remove('dock'); for (const k of ['left', 'right', 'top']) pill.style[k] = ''; return; }
    const a = logo.getBoundingClientRect(), b = tools.getBoundingClientRect(), L = a.right + 8, R = innerWidth - b.left + 8;
    pill.classList.add('dock'); Object.assign(pill.style, { left: L + 'px', right: R + 'px', top: a.top + a.height / 2 + 'px' }); };
  const upd0 = upd, upd2 = s => { upd0(s); requestAnimationFrame(place); };
  onSyncStatus(upd2); addEventListener('online', () => upd2(syncState)); addEventListener('offline', () => upd2(syncState)); addEventListener('resize', place); addEventListener('orientationchange', () => setTimeout(place, 200));
  setInterval(() => pill.style.display !== 'none' && place(), 1500); }
window.addEventListener('isales:authlost', () => { logout(); mounted = null; render(); });
detectServer().finally(render); render();
/* After the first screen is up, quietly fetch the heavy files other screens need so moving between pages feels instant. */
const warm = () => { const g = data.geometry, files = ['assets/photos/map.webp', ...Object.keys(g).map(f => `assets/plan-bg/${f}.webp`), ...Object.values(data.units).map(u => `assets/plans/${u.code}.png`), ...data.project.photos.map(p => p.src).filter(x => x.startsWith('/img/')), ...(String(data.project.mapImage || '').startsWith('/img/') ? [data.project.mapImage] : [])]; files.forEach(f => { const i = new Image(); i.decoding = 'async'; i.src = f; }); };
if (data.user) (window.requestIdleCallback || (f => setTimeout(f, 1500)))(warm, { timeout: 4000 });
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => (window.requestIdleCallback || (f => setTimeout(f, 3000)))(() => r.active?.postMessage('precache'), { timeout: 8000 })).catch(() => {});
