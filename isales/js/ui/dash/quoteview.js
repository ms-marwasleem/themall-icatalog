import { h } from '../dom.js';
import { modal } from '../dialog.js';
import { X } from './strings.js';

/** Opens a sent quote (the client's own page, staff view: not counted as an open) in a pop-up over the dashboard.
 *  Closing it (✕ or tap outside) leaves the dashboard exactly where it was: same tab, scroll, filters and open card. */
export function openQuote(id) {
  const frame = h('iframe.qprev', { src: '/s/' + encodeURIComponent(id) + '?view=1&embed=1', title: X().cl.openQuote });
  return modal(h('div.qprev-box', {}, frame));
}
