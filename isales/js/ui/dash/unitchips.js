import { h } from '../dom.js';
import { v } from '../palette.js';
export const stColor = k => ({ reserved: v('viz-gold'), sold: v('viz-red'), available: v('viz-green') }[k] || v('viz-grey'));
/** unitChips(codes, chipOf): the ONE dashboard component for a list of units inside a table cell.
 *  Shows the first UNITS_SHOWN chips; the rest sit behind a small «+N» button that opens a drop-down (closes on outside click / Esc).
 *  The row height never changes and the text never leaves the cell. chipOf(code) returns one chip node. */
export const UNITS_SHOWN = 2;
let wired = false, openPop = null;
const close = () => { if (openPop) { openPop.pop.hidden = true; openPop.pop.remove(); openPop.btn.setAttribute('aria-expanded', 'false'); openPop = null; } };
const place = (btn, pop) => {
  const r = btn.getBoundingClientRect(), w = pop.offsetWidth, hgt = pop.offsetHeight, vw = innerWidth, vh = innerHeight;
  const rtl = getComputedStyle(btn).direction === 'rtl';
  let x = rtl ? r.right - w : r.left; x = Math.max(8, Math.min(x, vw - w - 8));
  let y = r.bottom + 6; if (y + hgt > vh - 8) y = r.top - hgt - 6;
  y = Math.max(8, Math.min(y, vh - hgt - 8));
  pop.style.insetInlineStart = 'auto'; pop.style.left = x + 'px'; pop.style.top = y + 'px';
};
export const unitChips = (codes, chipOf, shown = UNITS_SHOWN) => {
  if (!codes.length) return h('span.dim', {}, '—');
  const head = codes.slice(0, shown), rest = codes.slice(shown);
  if (!rest.length) return h('div.uchips.uone', {}, ...head.map(chipOf));
  if (!wired) {
    wired = true;
    document.addEventListener('click', e => { if (!e.target.closest?.('.umore, .umore-pop')) close(); }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    addEventListener('resize', close); document.addEventListener('scroll', close, true);
  }
  const pop = h('div.umore-pop', { role: 'menu', hidden: true }, ...rest.map(chipOf)),
    btn = h('button.umore-btn', { type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: () => {
      const was = openPop?.pop === pop; close(); if (was) return;
      document.body.append(pop); pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); openPop = { pop, btn }; place(btn, pop);
    } }, '+' + rest.length, h('i.amenu-car'));
  return h('div.uchips.uone', {}, ...head.map(chipOf), h('span.umore', {}, btn, pop));
};
