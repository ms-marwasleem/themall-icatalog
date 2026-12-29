import { h } from './dom.js';
import { icon } from './icons.js';
import { getLang } from '../i18n.js';
import { THEMES, getTheme, setTheme } from '../theme.js';

const L = {
  ar: { btn: 'المظهر', title: 'اختر المظهر', dark: 'داكن', gold: 'ذهبي', light: 'أبيض' },
  en: { btn: 'Theme', title: 'Choose a theme', dark: 'Dark', gold: 'Gold', light: 'White' },
};
/** Bottom-corner button that opens a small menu to switch the colour theme. */
export function themeButton() {
  const T = L[getLang() === 'en' ? 'en' : 'ar'];
  let pop = null;
  const close = () => { pop?.remove(); pop = null; document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', esc, true); };
  const outside = e => { if (pop && !pop.contains(e.target) && !btn.contains(e.target)) close(); };
  const esc = e => { if (e.key === 'Escape') close(); };
  const btn = h('button.tbtn.sm', { title: T.btn, 'aria-label': T.btn, 'aria-haspopup': 'true', html: icon('palette'), onclick: () => {
    if (pop) return close();
    pop = h('div.thpop', { role: 'menu', 'aria-label': T.title }, h('div.thh', {}, T.title),
      THEMES.map(k => h('button.thopt' + (getTheme() === k ? '.on' : ''), { role: 'menuitemradio', 'aria-checked': String(getTheme() === k), onclick: () => { setTheme(k); close(); } },
        h('i.thsw.' + k), h('span', {}, T[k]))));
    document.body.append(pop);
    const r = btn.getBoundingClientRect(), w = pop.offsetWidth, hh = pop.offsetHeight;
    pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    pop.style.top = Math.max(8, r.top - hh - 10) + 'px';
    document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', esc, true);
  } });
  return btn;
}
