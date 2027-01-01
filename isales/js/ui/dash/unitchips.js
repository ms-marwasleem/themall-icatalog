import { h } from '../dom.js';
import { v } from '../palette.js';
export const stColor = k => ({ reserved: v('viz-gold'), sold: v('viz-red'), available: v('viz-green') }[k] || v('viz-grey'));
/** unitChips(codes, chipOf): the ONE dashboard component for a list of units inside a table cell.
 *  Shows the first UNITS_SHOWN chips; the rest sit behind a small «+N» arrow that opens them INSIDE the cell (the row grows, the extra units appear under the visible ones); a second press closes them.
 *  chipOf(code) returns one chip node. */
export const UNITS_SHOWN = 2;
export const unitChips = (codes, chipOf, shown = UNITS_SHOWN, empty = '—') => {
  if (!codes.length) return h('span.dim.dempty', {}, empty);
  const head = codes.slice(0, shown), rest = codes.slice(shown);
  if (!rest.length) return h('div.uchips.uone', {}, ...head.map(chipOf));
  const extra = h('div.uextra', { hidden: true }, ...rest.map(chipOf)),
    btn = h('button.umore-btn', { type: 'button', 'aria-expanded': 'false', onclick: () => { const on = extra.hidden; extra.hidden = !on; btn.setAttribute('aria-expanded', String(on)); btn.classList.toggle('open', on); } }, '+' + rest.length, h('i.amenu-car'));
  return h('div.ucell', {}, h('div.uchips.uone', {}, ...head.map(chipOf), h('span.umore', {}, btn)), extra);
};
