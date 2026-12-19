import { h } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { t, getLang, setLang } from './i18n.js';
import { state, set, subscribe, data } from './store.js';
import * as S from './ui/screens.js';
import { shortlistPanel } from './ui/panels.js';

const NAV = [['home', 'home'], ['gallery', 'image'], ['location', 'pin'], ['floors', 'layers'], ['calc', 'calc']];
const root = document.getElementById('app');
let current = null, mounted = null, mountedLang = null;

function shell() {
  const T = t();
  const badge = h('span.badge', {}, String(state.shortlist.length));
  badge.hidden = !state.shortlist.length;
  const top = h('div.topbar', {}, h('div.brand', {}, h('div.logo', { html: '<i>i</i>SALES' }), h('div.sep'), h('div.proj', {}, data.project.name)),
    h('div.tools', {}, h('button.tbtn.lang', { onclick: () => { setLang(getLang() === 'ar' ? 'en' : 'ar'); mounted = null; render(); } }, getLang() === 'ar' ? 'EN' : 'ع'),
      h('button.tbtn.star', { onclick: openShortlist, html: icon('star') }, badge), h('button.tbtn', { html: icon('user') })));
  const content = h('div.content');
  const nav = h('nav.nav', {}, NAV.map(([k, ic]) => h('button' + (state.route === k ? '.active' : ''), { onclick: () => go(k), html: icon(ic) + `<span>${T[k]}</span>` })));
  root.replaceChildren(h('div.app', {}, top, content, nav));
  return content;
}
function go(route) { set({ route, showShortlist: false, selected: route === state.route ? state.selected : null, panel: 'floor' }); }
function openShortlist() { if (!['floors'].includes(state.route)) set({ route: 'floors', showShortlist: true }); else set({ showShortlist: !state.showShortlist }); }
function render() {
  const key = state.route + getLang();
  if (key !== mounted) {
    mounted = key; current?.destroy?.();
    const content = shell(); current = S[state.route](content);
    return;
  }
  const b = root.querySelector('.tbtn.star .badge'); if (b) { b.textContent = state.shortlist.length; b.hidden = !state.shortlist.length; }
  current.update?.();
}
setLang(getLang());
subscribe(render); render();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
